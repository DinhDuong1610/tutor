"""Kiểm tra tương đương với MatchingScoreTest.java (backend) và các luật lọc/phá hòa của eval.py.

    cd ai-worker && uv run pytest ../scripts/eval/cr017/test_eval.py
"""

import importlib.util
import json
from decimal import Decimal
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("cr017_eval", HERE / "eval.py")
ev = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ev)


def n(s):
    return Decimal(s)


def test_java_all_four_weight_rows_have_hand_calculated_totals():
    # s=.8 e=.6 a=.4 d=.2 m=.7 v=.5, như MatchingScoreTest
    assert ev.total(True, False, n(".8"), n(".6"), n(".4"), None, n(".7"), n(".5")) == n(".670000")
    assert ev.total(True, True, n(".8"), n(".6"), n(".4"), n(".2"), n(".7"), n(".5")) == n(".620000")
    assert ev.total(False, False, None, n(".6"), n(".4"), None, n(".7"), n(".5")) == n(".565000")
    assert ev.total(False, True, None, n(".6"), n(".4"), n(".2"), n(".7"), n(".5")) == n(".510000")


def test_java_semantic_clamps_and_rounds_to_six_places():
    assert ev.semantic(-1) == 0
    assert ev.semantic(0) == n(".5")
    assert ev.semantic(1.00001) == 1
    assert ev.semantic(-1.00001) == 0
    assert ev.semantic(0.33333333) == n(".666667")


def test_java_preferences_mean_and_jaccard():
    assert ev.preferences([], None, [], [], [], []) == n(".5")
    # mục tiêu 1/2, bộ sách 1, phong cách 1/3 -> 11/18
    assert ev.preferences(["FOUNDATION", "ADVANCED"], "CANH_DIEU", ["a", "b"],
                          ["FOUNDATION"], ["CANH_DIEU"], ["b", "c"]) == n(".611111")
    assert ev.preferences([], "CANH_DIEU", [], [], [], []) == 0


def test_java_distance_and_haversine():
    assert ev.distance(5, 10) == n(".5")
    assert ev.distance(20, 10) == 0
    assert ev.haversine(10, 106, 10, 106) == 0
    assert 20015.0 <= ev.haversine(0, 0, 0, 180) <= 20016.0


def test_experience_availability_verification_components():
    assert ev.experience_score(30) == n(".500000")
    assert ev.experience_score(120) == 1
    assert ev.availability_score(1, 3) == n(".333333")
    assert ev.availability_score(0, 0) == n(".500000")
    assert ev.verification_score(["DEGREE"]) == n(".5")
    assert ev.verification_score(["DEGREE", "EXPERIENCE", "CRIMINAL_RECORD"]) == 1


def test_mode_matching_table():
    ok = ev.mode_allows
    assert ok("ONLINE", "ONLINE") and ok("ONLINE", "BOTH") and not ok("ONLINE", "IN_PERSON")
    assert ok("IN_PERSON", "IN_PERSON") and ok("IN_PERSON", "BOTH") and not ok("IN_PERSON", "ONLINE")
    assert all(ok("BOTH", t) for t in ("ONLINE", "IN_PERSON", "BOTH"))


WARDS = {
    "A": {"code": "A", "province_code": "01", "latitude": 21.0, "longitude": 105.8},
    "B": {"code": "B", "province_code": "01", "latitude": 21.0, "longitude": 105.9},
    "C": {"code": "C", "province_code": "79", "latitude": 10.8, "longitude": 106.7},
}


def tutor(mode="IN_PERSON", base="B", area=None, **kw):
    t = {"id": "T", "teaching_mode": mode, "base_ward_code": base, "teaching_area": area or
         {"kind": "RADIUS", "radius_km": 20}, "experience_months": 12, "rate_vnd_60": 100,
         "learning_goals_taught": [], "curricula": [], "teaching_styles": [], "verified_kinds": [],
         "gender": None, "free_windows": ["W"]}
    t.update(kw)
    return t


def need(mode="IN_PERSON", ward="A", **kw):
    n_ = {"id": "N", "teaching_mode": mode, "ward_code": ward, "learning_goals": [], "curriculum": None,
          "teaching_styles": [], "tutor_gender_required": None, "criminal_record_required": False,
          "budget_vnd_session": 100, "duration_minutes": 60, "preferred_windows": ["W"]}
    n_.update(kw)
    return n_


def test_location_in_person_radius_and_missing_data():
    assert ev.location(need(), tutor(), WARDS)[0] is True
    assert ev.location(need(), tutor(area={"kind": "RADIUS", "radius_km": 5}), WARDS)[0] is False
    assert ev.location(need(), tutor(base=None), WARDS)[0] is False          # thiếu dữ liệu là không đạt
    assert ev.location(need(), tutor(area={"kind": "LIST", "division_codes": ["79"]}), WARDS)[0] is False
    assert ev.location(need(), tutor(area={"kind": "LIST", "division_codes": ["01"]}), WARDS)[0] is True
    assert ev.location(need("ONLINE", None), tutor("ONLINE", None, None), WARDS)[0] is True


def test_both_need_requires_location_only_from_in_person_tutors():
    far = tutor(area={"kind": "RADIUS", "radius_km": 1})
    assert ev.location(need("BOTH"), far, WARDS)[0] is False
    assert ev.location(need("BOTH"), tutor("BOTH", area={"kind": "RADIUS", "radius_km": 1}), WARDS)[0] is True


def test_d_only_for_in_person_need_and_list_area_uses_default_radius():
    rows = ev.score_need(need(), [tutor(area={"kind": "LIST", "division_codes": ["01"]})], WARDS, None)
    assert rows[0]["d"] == ev.distance(rows[0]["km"], 10)
    rows = ev.score_need(need("BOTH"), [tutor("BOTH")], WARDS, None)
    assert rows[0]["d"] is None


def test_hard_filters_gender_criminal_budget_schedule():
    assert ev.passes(need(tutor_gender_required="FEMALE"), tutor(gender=None), WARDS) is None
    assert ev.passes(need(tutor_gender_required="FEMALE"), tutor(gender="FEMALE"), WARDS) is not None
    assert ev.passes(need(criminal_record_required=True), tutor(), WARDS) is None
    assert ev.passes(need(budget_vnd_session=99), tutor(), WARDS) is None
    assert ev.passes(need(preferred_windows=["X"]), tutor(), WARDS) is None


def make_row(i, **kw):
    r = {"id": i, "s": n(".5"), "m": n(".5"), "e": n(".5"), "d": None, "S": n(".5"), "B": n(".5")}
    r.update(kw)
    return r


def test_tie_break_order_for_s_and_b():
    rows = [make_row("T3"), make_row("T1", s=n(".6")), make_row("T2", s=n(".6"), m=n(".7")),
            make_row("T4", s=n(".6"), m=n(".7"), e=n(".8"))]
    assert [r["id"] for r in ev.rank(rows, "S")] == ["T4", "T2", "T1", "T3"]
    # B bỏ s; còn m, e, d rồi mã
    assert [r["id"] for r in ev.rank(rows, "B")] == ["T4", "T2", "T1", "T3"]
    rows = [make_row("T9", d=n(".4")), make_row("T8"), make_row("T7", d=n(".4"))]
    assert [r["id"] for r in ev.rank(rows, "B")] == ["T7", "T9", "T8"]


def test_ndcg_bootstrap_and_preregistered_rule():
    labels = {"a": 3, "b": 0, "c": 2}
    assert ev.ndcg_at_k(["a", "c", "b"], labels) == pytest.approx(1.0)
    assert ev.ndcg_at_k(["b", "c", "a"], labels) < 1.0
    assert ev.ndcg_at_k(["a"], {"a": 0}) is None
    lo, hi = ev.paired_bootstrap([0.1] * 20)
    assert lo == pytest.approx(0.1) and hi == pytest.approx(0.1)
    assert ev.paired_bootstrap([0.2, -0.1, 0.3, 0.0]) == ev.paired_bootstrap([0.2, -0.1, 0.3, 0.0])  # seed cố định
    assert ev.decide(0.6, 0.5, 0.01) is True
    assert ev.decide(0.6, 0.5, -0.01) is False
    assert ev.decide(0.5, 0.6, 0.01) is False


def test_test_split_lock_refuses_second_run(tmp_path):
    lock = tmp_path / "test.lock"
    ev.lock_check("test", False, "sha", lock)
    assert lock.exists()
    with pytest.raises(SystemExit):
        ev.lock_check("test", False, "sha", lock)
    ev.lock_check("test", True, "sha", lock)  # --force
    ev.lock_check("dev", False, "sha", tmp_path / "dev.lock")
    assert not (tmp_path / "dev.lock").exists()


def test_corpus_files_have_provenance_and_label_templates_have_shape():
    prov = "Tổng hợp do agent soạn ngày 16/12/2026, chờ Đính duyệt; không phải dữ liệu người thật"
    for name in ("corpus/tutors.json", "corpus/needs-dev.json", "corpus/needs-test.json", "corpus/geo.json"):
        assert json.loads((HERE / name).read_text(encoding="utf-8"))["provenance"] == prov
    for split in ("dev", "test"):
        path = HERE / f"labels/labels-{split}.json"
        if path.exists():
            labels = ev.load_labels(path)
            assert all(v in (None, 0, 1, 2, 3) for per in labels.values() for v in per.values())
