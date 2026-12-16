"""CR-017 M10: bộ đánh giá offline cho S-v2 (có AI) và B-v2 (không AI).

Lọc cứng, thành phần điểm, công thức và phá hòa bám đúng backend
(`MatchingScore`, `MatchingRunService.rank/location`); embedding dùng đúng mã của ai-worker.
Chạy từ thư mục ai-worker để có môi trường uv:

    cd ai-worker && uv run python ../scripts/eval/cr017/eval.py --split dev

Không có nhãn của Đính thì chỉ in xếp hạng, độ trễ, phân bố hiển thị, độ phân tán cosine.
Nhãn chỉ do Đính gán (labels/labels-*.json); script không bao giờ điền nhãn.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import statistics
import sys
import time
from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
CORPUS = HERE / "corpus"
LABELS = HERE / "labels"
RESULTS = HERE / "results"
TOP = 5
SEED = 20261216
RESAMPLES = 10000
SCALE = Decimal("0.000001")
DEFAULT_RADIUS = 10.0
NO_LABEL_MESSAGE = "Chưa có nhãn của Đính: không tính nDCG"

# ---------------------------------------------------------------------------
# Thành phần điểm: bản Python của MatchingScore.java / MatchingSchedule.java
# ---------------------------------------------------------------------------


def rounded(value: float) -> Decimal:
    """BigDecimal.valueOf(clamp(value, 0, 1)).setScale(6, HALF_UP)."""
    if not math.isfinite(value):
        raise ValueError("Non-finite matching component")
    return Decimal(repr(min(max(value, 0.0), 1.0))).quantize(SCALE, rounding=ROUND_HALF_UP)


def semantic(cosine: float) -> Decimal:
    return rounded((cosine + 1) / 2)


def distance(km: float, radius: float) -> Decimal:
    return rounded(1 - min(km, radius) / radius)


def preferences(goals, curriculum, styles, taught_goals, curricula, taught_styles) -> Decimal:
    total = 0.0
    count = 0
    if goals:
        total += sum(1 for g in goals if g in taught_goals) / len(goals)
        count += 1
    if curriculum is not None:
        total += 1 if curriculum in curricula else 0
        count += 1
    if styles:
        union = set(styles) | set(taught_styles)
        total += sum(1 for s in styles if s in taught_styles) / len(union)
        count += 1
    return rounded(0.5 if count == 0 else total / count)


WEIGHTS = {
    # (có AI, trực tiếp): trọng số cho [s, e, a, d, m, v] hoặc [e, a, d, m, v]
    (True, True): ("0.40", "0.15", "0.15", "0.10", "0.15", "0.05"),
    (True, False): ("0.45", "0.20", "0.15", "0", "0.15", "0.05"),
    (False, True): ("0.35", "0.20", "0.15", "0.20", "0.10"),
    (False, False): ("0.40", "0.25", "0", "0.25", "0.10"),
}


def total(use_semantic, in_person, s, e, a, d, m, v) -> Decimal:
    components = [s, e, a, d, m, v] if use_semantic else [e, a, d, m, v]
    result = Decimal(0)
    for component, weight in zip(components, WEIGHTS[(use_semantic, in_person)], strict=True):
        if component is not None:
            result += component * Decimal(weight)
    return result.quantize(SCALE, rounding=ROUND_HALF_UP)


def haversine(lat1, lon1, lat2, lon2) -> float:
    lat = math.radians(lat2 - lat1)
    lon = math.radians(lon2 - lon1)
    a = math.sin(lat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(lon / 2) ** 2
    return 6371.0088 * 2 * math.asin(math.sqrt(min(max(a, 0.0), 1.0)))


def experience_score(months: int) -> Decimal:
    return (Decimal(min(months, 60)) / Decimal(60)).quantize(SCALE, rounding=ROUND_HALF_UP)


def availability_score(fitting: int, windows: int) -> Decimal:
    if windows == 0:
        return Decimal("0.500000")
    return (Decimal(fitting) / Decimal(windows)).quantize(SCALE, rounding=ROUND_HALF_UP)


def verification_score(kinds) -> Decimal:
    return rounded((0.5 if "DEGREE" in kinds else 0) + (0.5 if "EXPERIENCE" in kinds else 0))


# ---------------------------------------------------------------------------
# Lọc cứng: bản Python của matchableTutors filter + location() + lịch
# ---------------------------------------------------------------------------


def mode_allows(need_mode: str, tutor_mode: str) -> bool:
    if need_mode == "BOTH":
        return True
    return tutor_mode in (need_mode, "BOTH")


def location(need: dict, tutor: dict, wards: dict):
    """Trả (được phép, km hoặc None, bán kính d). Giống MatchingRunService.location."""
    if need["teaching_mode"] == "ONLINE" or tutor["teaching_mode"] == "ONLINE":
        return True, None, DEFAULT_RADIUS
    required = need["teaching_mode"] == "IN_PERSON" or (
        need["teaching_mode"] == "BOTH" and tutor["teaching_mode"] == "IN_PERSON"
    )
    child = wards.get(need.get("ward_code"))
    base = wards.get(tutor.get("base_ward_code"))
    area = tutor.get("teaching_area")
    km = None
    if child and base and None not in (child["latitude"], child["longitude"], base["latitude"], base["longitude"]):
        km = haversine(child["latitude"], child["longitude"], base["latitude"], base["longitude"])
    if child is None or base is None or area is None:
        return (not required), None, DEFAULT_RADIUS
    if area["kind"] == "LIST":
        codes = area["division_codes"]
        in_list = need["ward_code"] in codes or child["province_code"] in codes
        return (not required or in_list), km, DEFAULT_RADIUS
    if area["kind"] != "RADIUS" or km is None:
        return (not required), None, DEFAULT_RADIUS
    return (not required or km <= area["radius_km"]), km, float(area["radius_km"])


def passes(need: dict, tutor: dict, wards: dict):
    """Trả (đạt, km, bán kính, số cửa sổ khớp) hoặc (False, ...)."""
    if not mode_allows(need["teaching_mode"], tutor["teaching_mode"]):
        return None
    if need["tutor_gender_required"] and tutor["gender"] != need["tutor_gender_required"]:
        return None
    if need["criminal_record_required"] and "CRIMINAL_RECORD" not in tutor["verified_kinds"]:
        return None
    max_rate = need["budget_vnd_session"] * 60 // need["duration_minutes"]
    if tutor["rate_vnd_60"] > max_rate:
        return None
    allowed, km, radius = location(need, tutor, wards)
    if not allowed:
        return None
    preferred = need["preferred_windows"]
    free = set(tutor["free_windows"])
    fitting = sum(1 for w in preferred if w in free)
    if (preferred and fitting == 0) or (not preferred and not free):
        return None  # không có buổi nào đặt được
    return km, radius, fitting


# ---------------------------------------------------------------------------
# Xếp hạng
# ---------------------------------------------------------------------------


def score_need(need: dict, tutors: list[dict], wards: dict, cosines: dict | None):
    """Trả danh sách ứng viên đã lọc, kèm điểm S (nếu có cosines) và B."""
    in_person = need["teaching_mode"] == "IN_PERSON"
    rows = []
    for tutor in tutors:
        ok = passes(need, tutor, wards)
        if ok is None:
            continue
        km, radius, fitting = ok
        e = experience_score(tutor["experience_months"])
        a = availability_score(fitting, len(need["preferred_windows"]))
        m = preferences(need["learning_goals"], need["curriculum"], need["teaching_styles"],
                        tutor["learning_goals_taught"], tutor["curricula"], tutor["teaching_styles"])
        v = verification_score(tutor["verified_kinds"])
        d = distance(km, radius) if in_person and km is not None else None
        row = {"id": tutor["id"], "e": e, "a": a, "m": m, "v": v, "d": d, "km": km, "s": None, "cos": None}
        row["B"] = total(False, in_person, None, e, a, d, m, v)
        if cosines is not None:
            cos = cosines[tutor["id"]]
            row["cos"] = cos
            row["s"] = semantic(cos)
            row["S"] = total(True, in_person, row["s"], e, a, d, m, v)
        rows.append(row)
    return rows


def rank(rows: list[dict], key: str) -> list[dict]:
    """Điểm giảm dần; S: rồi s, m, e, d giảm dần; B: m, e, d; cuối cùng mã gia sư tăng dần."""
    def sort_key(r):
        d = r["d"] if r["d"] is not None else Decimal(0)
        parts = [-r[key]]
        if key == "S":
            parts.append(-r["s"])
        parts += [-r["m"], -r["e"], -d]
        return (*parts, r["id"])
    return sorted(rows, key=sort_key)


# ---------------------------------------------------------------------------
# Nhãn, nDCG, bootstrap, luật định trước
# ---------------------------------------------------------------------------


def dcg(gains) -> float:
    return sum((2 ** g - 1) / math.log2(i + 2) for i, g in enumerate(gains))


def ndcg_at_k(ranked_ids, labels: dict, k: int = TOP):
    ideal = dcg(sorted(labels.values(), reverse=True)[:k])
    if ideal == 0:
        return None
    return dcg([labels[t] for t in ranked_ids[:k]]) / ideal


def paired_bootstrap(diffs, resamples: int = RESAMPLES, seed: int = SEED):
    import numpy as np

    rng = np.random.default_rng(seed)
    arr = np.asarray(diffs, dtype=float)
    idx = rng.integers(0, len(arr), size=(resamples, len(arr)))
    means = arr[idx].mean(axis=1)
    return float(np.percentile(means, 2.5)), float(np.percentile(means, 97.5))


def decide(mean_a: float, mean_b: float, lo: float) -> bool:
    """Luật định trước (PLAN-MATCHING-AI mục 8): A mặc định chỉ khi A > B và CI của A−B không chứa 0."""
    return mean_a > mean_b and lo > 0


def load_labels(path: Path):
    data = json.loads(path.read_text(encoding="utf-8"))
    return data["labels"]


def labels_complete(labels: dict) -> bool:
    return all(v is not None for per_need in labels.values() for v in per_need.values())


def validate_labels(labels: dict, candidates: dict):
    for need_id, rows in candidates.items():
        given = labels.get(need_id, {})
        missing = {r["id"] for r in rows} - set(given)
        if missing:
            raise SystemExit(f"Nhãn thiếu {need_id}: {sorted(missing)}; tạo lại mẫu bằng --make-labels")
        for tutor_id, value in given.items():
            if value is not None and value not in (0, 1, 2, 3):
                raise SystemExit(f"Nhãn không hợp lệ {need_id}/{tutor_id}: {value!r} (chỉ 0-3)")


def make_label_template(split: str, needs: list[dict], tutors: list[dict], wards: dict, corpus_sha: str):
    path = LABELS / f"labels-{split}.json"
    if path.exists():
        existing = load_labels(path)
        if any(v is not None for per in existing.values() for v in per.values()):
            raise SystemExit(f"{path.name} đã có nhãn; không ghi đè")
    labels = {n["id"]: {t["id"]: None for t in tutors if passes(n, t, wards) is not None} for n in needs}
    doc = {
        "provenance": "Tổng hợp do agent soạn ngày 16/12/2026, chờ Đính duyệt; không phải dữ liệu người thật",
        "split": split,
        "scale": "0 = không phù hợp, 1 = phù hợp yếu, 2 = phù hợp, 3 = rất phù hợp. Chỉ Đính gán; null = chưa gán",
        "corpus_sha256": corpus_sha,
        "labels": labels,
    }
    path.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return path, sum(len(v) for v in labels.values())


# ---------------------------------------------------------------------------
# Embedding bằng mã thật của ai-worker
# ---------------------------------------------------------------------------


def embedding_text(kind: str, raw: str) -> str:
    """Giống EmbeddingText.build: lọc câu liên hệ/sức khỏe, bỏ dấu câu, tiền tố query/passage."""
    from tutorbridge_worker.embedding import filter_text

    prefix = "query: " if kind == "NEED_VERSION" else "passage: "
    filtered = filter_text(raw, kind)[len(prefix):]
    import re

    return prefix + " ".join(re.sub(r"[.!?;\r\n]+", " ", filtered).split())


def tutor_raw(tutor: dict) -> str:
    parts = [tutor["description"]]
    for field in ("learning_goals_taught", "curricula", "teaching_styles"):
        if tutor[field]:
            parts.append(", ".join(tutor[field]))
    return ". ".join(parts)


def load_encoder():
    sys.path.insert(0, str(ROOT / "ai-worker" / "src"))
    from tutorbridge_worker.embedding import DEFAULT_DIR, OnnxEncoder

    env = dict(os.environ)
    directory = Path(env.get("TB_EMBEDDING_MODEL_DIR", str(DEFAULT_DIR)))
    # Máy cục bộ không có hash đã duyệt trong biến môi trường: tính từ chính tệp đang dùng.
    for filename, variable in (("model.onnx", "TB_EMBEDDING_MODEL_SHA256"),
                               ("tokenizer.json", "TB_EMBEDDING_TOKENIZER_SHA256")):
        env.setdefault(variable, hashlib.sha256((directory / filename).read_bytes()).hexdigest())
    env["TB_EMBEDDING_MODEL_DIR"] = str(directory)
    encoder = OnnxEncoder.from_env(env)
    if encoder is None:
        raise SystemExit(f"Không nạp được model embedding ở {directory}")
    return encoder, directory


# ---------------------------------------------------------------------------
# Báo cáo
# ---------------------------------------------------------------------------


def sha_of(paths) -> str:
    h = hashlib.sha256()
    for p in paths:
        h.update(Path(p).read_bytes())
    return h.hexdigest()


def gini(values) -> float:
    xs = sorted(values)
    n, s = len(xs), sum(xs)
    if n == 0 or s == 0:
        return 0.0
    return sum((2 * (i + 1) - n - 1) * x for i, x in enumerate(xs)) / (n * s)


def pct(values, q):
    xs = sorted(values)
    return xs[min(len(xs) - 1, math.ceil(q * len(xs)) - 1)]


def lock_check(split: str, force: bool, corpus_sha: str, lock_path: Path | None = None) -> Path:
    lock = lock_path or RESULTS / f"{split}.lock"
    if split == "test":
        if lock.exists() and not force:
            raise SystemExit(f"Tập test chỉ chạy một lần; đã có {lock.name}. Dùng --force nếu thật sự cần chạy lại.")
        lock.parent.mkdir(parents=True, exist_ok=True)
        lock.write_text(json.dumps({"ran_at": datetime.now(UTC).isoformat(), "corpus_sha256": corpus_sha,
                                    "forced": force}, indent=1) + "\n", encoding="utf-8")
    return lock


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--split", choices=["dev", "test"], required=True)
    parser.add_argument("--force", action="store_true", help="cho phép chạy lại tập test")
    parser.add_argument("--make-labels", action="store_true", help="ghi mẫu nhãn rỗng (null) rồi thoát")
    args = parser.parse_args(argv)
    sys.stdout.reconfigure(encoding="utf-8")

    tutor_file = CORPUS / "tutors.json"
    need_file = CORPUS / f"needs-{args.split}.json"
    geo_file = CORPUS / "geo.json"
    corpus_sha = sha_of([tutor_file, need_file, geo_file])
    tutors = json.loads(tutor_file.read_text(encoding="utf-8"))["tutors"]
    needs = json.loads(need_file.read_text(encoding="utf-8"))["needs"]
    wards = {w["code"]: w for w in json.loads(geo_file.read_text(encoding="utf-8"))["wards"]}

    if args.make_labels:
        path, count = make_label_template(args.split, needs, tutors, wards, corpus_sha)
        print(f"Đã ghi mẫu nhãn rỗng {path} ({count} ô null). Chỉ Đính điền 0-3.")
        return 0

    encoder, model_dir = load_encoder()
    lock_check(args.split, args.force, corpus_sha)

    print("CR-017 M10: đánh giá S-v2 (A, có AI) và B-v2 (B, không AI)")
    print("Dữ liệu: Tổng hợp do agent soạn ngày 16/12/2026, chờ Đính duyệt; không phải dữ liệu người thật")
    print(f"Tập: {args.split} | {len(needs)} nhu cầu | {len(tutors)} gia sư | corpus sha256 {corpus_sha[:16]}")
    print(f"Model: multilingual-e5-small, cấu hình e5s-v1, thư mục {model_dir}")

    import numpy as np

    t0 = time.perf_counter()
    tutor_vec = {t["id"]: np.asarray(encoder.encode(embedding_text("TUTOR_PROFILE", tutor_raw(t)), 384))
                 for t in tutors}
    tutor_ms = (time.perf_counter() - t0) * 1000
    print(f"Embedding {len(tutors)} gia sư: {tutor_ms:.0f} ms ({tutor_ms / len(tutors):.0f} ms/hồ sơ)")

    candidates, top_a, top_b, lat, spreads = {}, {}, {}, [], []
    exposure_a = {t["id"]: 0 for t in tutors}
    exposure_b = {t["id"]: 0 for t in tutors}
    eligible_any = set()
    jaccards = []
    print("\n== Top-5 mỗi nhu cầu ==")
    for need in needs:
        t1 = time.perf_counter()
        qvec = np.asarray(encoder.encode(embedding_text("NEED_VERSION", need["goal"]), 384))
        t2 = time.perf_counter()
        cos = {t["id"]: float(np.dot(qvec, tutor_vec[t["id"]])) for t in tutors}
        rows = score_need(need, tutors, wards, cos)
        t3 = time.perf_counter()
        ranked_a = rank(rows, "S")[:TOP]
        t4 = time.perf_counter()
        ranked_b = rank(rows, "B")[:TOP]
        t5 = time.perf_counter()
        lat.append({"embed_need": (t2 - t1) * 1000, "filter_score": (t3 - t2) * 1000,
                    "rank_A": (t4 - t3) * 1000, "rank_B": (t5 - t4) * 1000})
        candidates[need["id"]] = rows
        top_a[need["id"]] = [r["id"] for r in ranked_a]
        top_b[need["id"]] = [r["id"] for r in ranked_b]
        for r in rows:
            eligible_any.add(r["id"])
        for r in ranked_a:
            exposure_a[r["id"]] += 1
        for r in ranked_b:
            exposure_b[r["id"]] += 1
        cs = [r["cos"] for r in rows]
        if cs:
            spreads.append((need["id"], min(cs), statistics.median(cs), max(cs)))
        union = set(top_a[need["id"]]) | set(top_b[need["id"]])
        if union:
            jaccards.append(len(set(top_a[need["id"]]) & set(top_b[need["id"]])) / len(union))
        print(f"\n{need['id']} [{need['teaching_mode']}] ứng viên sau lọc cứng: {len(rows)}")
        print(f"  Nhu cầu: {need['goal']}")
        for name, ranked, key in (("A S-v2", ranked_a, "S"), ("B B-v2", ranked_b, "B")):
            line = ", ".join(f"{r['id']}={r[key]}" for r in ranked) or "(không có ứng viên)"
            print(f"  {name}: {line}")

    print("\n== Độ phân tán cosine (trên ứng viên sau lọc cứng) ==")
    print("need   min      median   max      khoảng")
    for nid, lo, med, hi in spreads:
        print(f"{nid:6} {lo:.4f}   {med:.4f}   {hi:.4f}   {hi - lo:.4f}")
    if spreads:
        all_cos = [r["cos"] for rows in candidates.values() for r in rows]
        ranges = [hi - lo for _, lo, _, hi in spreads]
        print(f"Toàn tập: min {min(all_cos):.4f} / median {statistics.median(all_cos):.4f} / max {max(all_cos):.4f}; "
              f"khoảng mỗi nhu cầu: median {statistics.median(ranges):.4f}, nhỏ nhất {min(ranges):.4f}, lớn nhất {max(ranges):.4f}")
        print("Ghi chú: s = (cos+1)/2 nên khoảng s bằng một nửa khoảng cos.")

    print("\n== Độ trễ mỗi nhu cầu (ms, CPU, một luồng) ==")
    for key in ("embed_need", "filter_score", "rank_A", "rank_B"):
        xs = [x[key] for x in lat]
        print(f"{key:13} median {statistics.median(xs):8.2f}  p95 {pct(xs, .95):8.2f}  max {max(xs):8.2f}")
    print("Chi phí tiền: 0 đồng (model chạy trên máy, không gọi API).")

    print("\n== Phân bố hiển thị (số nhu cầu mà gia sư vào top-5) ==")
    pool = sorted(eligible_any)
    for name, exp in (("A S-v2", exposure_a), ("B B-v2", exposure_b)):
        counts = [exp[t] for t in pool]
        shown = sum(1 for c in counts if c)
        slots = sum(counts)
        top3 = sum(sorted(counts, reverse=True)[:3])
        print(f"{name}: {shown}/{len(pool)} gia sư từng được hiển thị, {len(pool) - shown} không bao giờ; "
              f"nhiều nhất {max(counts)} lượt; 3 gia sư đầu chiếm {top3}/{slots} lượt; Gini {gini(counts):.3f}")
        print("  " + " ".join(f"{t}:{exp[t]}" for t in sorted(pool, key=lambda x: (-exp[x], x)) if exp[t]))
    if jaccards:
        print(f"Giao nhau top-5 giữa A và B (Jaccard trung bình): {statistics.mean(jaccards):.3f}")

    print("\n== nDCG@5 và luật định trước ==")
    label_path = LABELS / f"labels-{args.split}.json"
    labels = load_labels(label_path) if label_path.exists() else None
    if labels is None or not labels_complete(labels):
        print(NO_LABEL_MESSAGE)
        return 0
    validate_labels(labels, candidates)
    scores_a, scores_b, used = [], [], []
    for need in needs:
        per = labels[need["id"]]
        if not per:
            continue
        na, nb = ndcg_at_k(top_a[need["id"]], per), ndcg_at_k(top_b[need["id"]], per)
        if na is None:
            continue  # mọi nhãn bằng 0: không xếp hạng được
        scores_a.append(na); scores_b.append(nb); used.append(need["id"])
    if not used:
        print("Không nhu cầu nào có nhãn dương; không tính nDCG")
        return 0
    mean_a, mean_b = statistics.mean(scores_a), statistics.mean(scores_b)
    diffs = [a - b for a, b in zip(scores_a, scores_b, strict=True)]
    lo, hi = paired_bootstrap(diffs)
    print(f"{len(used)}/{len(needs)} nhu cầu dùng được (loại nhu cầu không có ứng viên hoặc toàn nhãn 0)")
    print(f"nDCG@5 A (S-v2) = {mean_a:.4f}; B (B-v2) = {mean_b:.4f}; A-B = {mean_a - mean_b:+.4f}")
    print(f"Bootstrap ghép cặp 95% CI của A-B: [{lo:+.4f}, {hi:+.4f}] ({RESAMPLES} lần lấy mẫu lại, seed {SEED})")
    if args.split == "test":
        verdict = "A làm mặc định" if decide(mean_a, mean_b, lo) else "B vẫn là mặc định"
        print(f"Luật định trước: {verdict} (A làm mặc định chỉ khi A hơn B trên test và CI không chứa 0)")
    else:
        print("Tập dev dùng để chọn model và kiểm trọng số; không áp luật định trước (chỉ áp trên test)")
    print("Giới hạn: một người gán nhãn (Đính), nhu cầu và gia sư tổng hợp; không suy ra hiệu quả ngoài tập này.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
