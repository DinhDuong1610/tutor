package com.tutorbridge.materials.source;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.platform.api.Actor;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

class MaterialReadHttpTest extends HttpTest {
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    Actor tutor;
    Actor parent;
    UUID classId;
    UUID versionId;

    @BeforeEach void setUp() {
        var f = new OfferFixture(jdbc, tx);
        var n = f.need(f.student());
        var t = f.tutor();
        tutor = new Actor(t.id(), Actor.Role.TUTOR, UUID.randomUUID());
        parent = new Actor(n.student().parentId(), Actor.Role.PARENT, UUID.randomUUID());
        classId = accept.accept(t.id(), f.offer(n, t), 1, UUID.randomUUID().toString()).id();
        versionId = material();
    }

    UUID material() {
        UUID m = UUID.randomUUID();
        UUID v = UUID.randomUUID();
        jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'Học liệu thử')")
                .params(m,classId,tutor.accountId()).update();
        jdbc.sql("""
                insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,
                  state,created_at,expires_at,filename,permission_basis)
                values (?,?,?,1,?,'application/pdf',10,repeat('0',64),'UPLOADING',now(),now()+interval '60 seconds','test.pdf','Được phép')
                """).params(v,m,classId,UUID.randomUUID().toString()).update();
        return v;
    }

    void grant(UUID v, String capability, String audience, UUID account) {
        jdbc.sql("""
                insert into material_grants(id,material_version_id,class_id,audience,account_id,capability,basis,granted_by)
                values (?,?,?,?,?,?,'Căn cứ thử',?)
                """).params(UUID.randomUUID(),v,classId,audience,account,capability,tutor.accountId()).update();
    }

    ResultActions read(Actor actor, String path) throws Exception {
        var request = get("/api/v1" + path);
        if (actor != null) request.with(sessions().as(actor));
        return mvc.perform(request).andExpect(Contract.matches());
    }
    String detail() { return "/material-versions/"+versionId; }
    String list() { return "/classes/"+classId+"/materials"; }

    @Test void AC_UC10_01_owner_metadata_has_no_original_content() throws Exception {
        read(tutor,detail()).andExpect(status().isOk()).andExpect(header().string("ETag","\"1\""))
                .andExpect(header().string("Cache-Control","private, no-store"))
                .andExpect(jsonPath("$.id").value(versionId.toString()))
                .andExpect(jsonPath("$.state").value("UPLOADING"))
                .andExpect(jsonPath("$.segmentCount").isEmpty())
                .andExpect(jsonPath("$.lowTextPages").isEmpty())
                .andExpect(jsonPath("$.capabilities.viewOriginal").value(false))
                .andExpect(jsonPath("$.objectKey").doesNotExist());
        read(tutor,list()).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1));
    }

    @Test void AC_UC10_01_two_families_outsiders_and_no_session() throws Exception {
        for (var a : new Actor[]{parent,newActor(Actor.Role.PARENT),newActor(Actor.Role.TUTOR),newActor(Actor.Role.ADMIN)}) {
            read(a,detail()).andExpect(status().isNotFound());
        }
        read(parent,list()).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        read(newActor(Actor.Role.PARENT),list()).andExpect(status().isNotFound());
        read(newActor(Actor.Role.TUTOR),list()).andExpect(status().isNotFound());
        read(null,detail()).andExpect(status().isUnauthorized());
        read(null,list()).andExpect(status().isUnauthorized());
    }

    @Test void INV_43_45_grants_are_separate_current_and_revoked_sources_hidden() throws Exception {
        jdbc.sql("update material_versions set state='REVIEW',extracted_characters=100,pdf_pages=3,low_text_pages=ARRAY[1,3] where id=?")
                .param(versionId).update();
        grant(versionId,"READ_DERIVATIVE","CLASS_MEMBERS",null);
        read(parent,detail()).andExpect(status().isOk())
                .andExpect(jsonPath("$.capabilities.readDerivative").value(true))
                .andExpect(jsonPath("$.capabilities.viewOriginal").value(false))
                .andExpect(jsonPath("$.capabilities.downloadOriginal").value(false))
                .andExpect(jsonPath("$.capabilities.useAi").value(false));
        jdbc.sql("update material_grants set revoked_at=now() where material_version_id=?").param(versionId).update();
        read(parent,detail()).andExpect(status().isNotFound());
        grant(versionId,"VIEW_ORIGINAL","ACCOUNT",parent.accountId());
        read(parent,detail()).andExpect(status().isOk()).andExpect(jsonPath("$.capabilities.viewOriginal").value(true));
        jdbc.sql("update material_grants set expires_at=now()-interval '1 second' where material_version_id=?").param(versionId).update();
        read(parent,detail()).andExpect(status().isNotFound());
        grant(versionId,"DOWNLOAD_ORIGINAL","CLASS_MEMBERS",null);
        jdbc.sql("update material_versions set state='REVOKED' where id=?").param(versionId).update();
        read(parent,detail()).andExpect(status().isNotFound());
        read(parent,list()).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        read(tutor,detail()).andExpect(status().isOk()).andExpect(jsonPath("$.capabilities.viewOriginal").value(false));
    }

    @Test void owner_gets_use_ai_only_from_an_explicit_owner_grant() throws Exception {
        jdbc.sql("update material_versions set state='READY',teacher_reviewed_at=now(),extracted_characters=100,pdf_pages=1 where id=?").param(versionId).update();
        Actor owner=tutor; // material() makes the tutor the owner
        read(owner,detail()).andExpect(status().isOk()).andExpect(jsonPath("$.capabilities.useAi").value(false));
        grant(versionId,"USE_AI","OWNER",null);
        read(owner,detail()).andExpect(status().isOk()).andExpect(jsonPath("$.capabilities.useAi").value(true));
    }

    @Test void INV_61_ended_class_keeps_owner_and_explicit_original_grant_but_disables_ai() throws Exception {
        jdbc.sql("update material_versions set state='REVIEW',extracted_characters=100,pdf_pages=1 where id=?").param(versionId).update();
        grant(versionId,"USE_AI","CLASS_MEMBERS",null);
        grant(versionId,"VIEW_ORIGINAL","ACCOUNT",parent.accountId());
        jdbc.sql("update classes set status='ENDED',ended_at=now()-interval '91 days' where id=?").param(classId).update();
        read(tutor,detail()).andExpect(status().isOk()).andExpect(jsonPath("$.capabilities.useAi").value(false))
                .andExpect(jsonPath("$.capabilities.readDerivative").value(false));
        read(parent,detail()).andExpect(status().isOk()).andExpect(jsonPath("$.capabilities.viewOriginal").value(true))
                .andExpect(jsonPath("$.capabilities.useAi").value(false));
    }

    @Test void INV_81_keyset_pagination_checks_limits_and_cursor() throws Exception {
        UUID second = material();
        String body=read(tutor,list()+"?limit=1").andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1)).andReturn().getResponse().getContentAsString();
        String cursor=com.jayway.jsonpath.JsonPath.read(body,"$.nextCursor");
        String first=com.jayway.jsonpath.JsonPath.read(body,"$.items[0].id");
        String expected=first.equals(second.toString()) ? versionId.toString() : second.toString();
        read(tutor,list()+"?limit=1&cursor="+cursor).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(expected)).andExpect(jsonPath("$.nextCursor").isEmpty());
        read(tutor,list()+"?limit=51").andExpect(status().isUnprocessableContent());
        read(tutor,list()+"?cursor=invalid").andExpect(status().isUnprocessableContent());
    }

    @Test void AC_UC10_03_metadata_preserves_version_and_counts_only_authorized_segments() throws Exception {
        jdbc.sql("update material_versions set state='REVIEW',extracted_characters=100,pdf_pages=3,low_text_pages=ARRAY[1,3] where id=?")
                .param(versionId).update();
        for (int i=1;i<=2;i++) {
            jdbc.sql("""
                    insert into source_segments(id,material_version_id,class_id,ordinal,locator,text_content,usable)
                    values (?,?,?,?,'Trang 2','Văn bản thử',?)
                    """).params(UUID.randomUUID(),versionId,classId,i,i==1).update();
        }
        grant(versionId,"READ_DERIVATIVE","ACCOUNT",parent.accountId());
        material();
        read(tutor,detail()).andExpect(status().isOk()).andExpect(jsonPath("$.segmentCount").value(2))
                .andExpect(jsonPath("$.lowTextPages[0]").value(1)).andExpect(jsonPath("$.lowTextPages[1]").value(3));
        read(parent,detail()).andExpect(status().isOk()).andExpect(jsonPath("$.segmentCount").value(1));
        read(parent,list()).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(versionId.toString()));
    }

    @Test void INV_01_22_lost_relation_and_locked_account_are_rechecked() throws Exception {
        jdbc.sql("update material_versions set state='REVIEW',extracted_characters=100,pdf_pages=1 where id=?")
                .param(versionId).update();
        grant(versionId,"VIEW_ORIGINAL","ACCOUNT",parent.accountId());
        read(parent,detail()).andExpect(status().isOk());
        var outsider=newActor(Actor.Role.PARENT);
        grant(versionId,"VIEW_ORIGINAL","ACCOUNT",outsider.accountId());
        read(outsider,detail()).andExpect(status().isNotFound());
        jdbc.sql("update students set parent_id=? where id=(select student_id from classes where id=?)")
                .params(outsider.accountId(),classId).update();
        read(parent,detail()).andExpect(status().isNotFound());
        read(parent,list()).andExpect(status().isNotFound());
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(tutor.accountId()).update();
        read(tutor,detail()).andExpect(status().isNotFound());
        read(tutor,list()).andExpect(status().isNotFound());
    }
}
