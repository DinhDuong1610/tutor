package com.tutorbridge.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import com.tutorbridge.platform.api.Actor;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class LessonLogHistoryTest extends LessonLogTestSupport {
    @Test void AC_UC13_02_04_history_is_paged_and_drafts_are_tutor_only() throws Exception {
        String id=draft();
        String versions="/api/v1/sessions/"+session+"/lesson-log-versions";
        String decisions="/api/v1/sessions/"+session+"/attendance-decisions";
        request(parent,get(versions)).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        publish(id,1,key()).andExpect(status().isOk());
        respond(parent,id,2,key(),"DISPUTE").andExpect(status().isOk());
        respond(parent,id,3,key(),"AGREE").andExpect(status().isOk());
        String next=JsonPath.read(request(tutor,post(versions).header("Idempotency-Key",key()).header("If-Match","\"4\"")
                .contentType(MediaType.APPLICATION_JSON).content(INPUT)).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),"$.id");
        var first=request(tutor,get(versions).param("limit","1")).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control","private, no-store")).andExpect(jsonPath("$.items[0].id").value(next))
                .andReturn().getResponse().getContentAsString();
        request(tutor,get(versions).param("limit","1").param("cursor",JsonPath.<String>read(first,"$.nextCursor")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(id)).andExpect(jsonPath("$.nextCursor").isEmpty());
        request(parent,get(versions)).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1));
        first=request(parent,get(decisions).param("limit","1")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].decision").value("AGREE")).andReturn().getResponse().getContentAsString();
        request(tutor,get(decisions).param("limit","1").param("cursor",JsonPath.<String>read(first,"$.nextCursor")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].decision").value("DISPUTE"))
                .andExpect(jsonPath("$.items[0].note").value("Ghi chú thử")).andExpect(jsonPath("$.nextCursor").isEmpty());
        for (String path:new String[]{versions,decisions}) {
            for (Actor outsider:new Actor[]{newActor(Actor.Role.PARENT),newActor(Actor.Role.TUTOR),newActor(Actor.Role.STUDENT)})
                request(outsider,get(path)).andExpect(status().isNotFound());
            request(null,get(path)).andExpect(status().isUnauthorized());
            request(parent,get(path).param("cursor","bad")).andExpect(status().isUnprocessableContent());
            request(parent,get(path).param("limit","51")).andExpect(status().isUnprocessableContent());
        }
        jdbc.sql("update classes set status='ENDED',ended_at=now() where id=?").param(classId).update();
        request(tutor,get(versions)).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1));
        request(parent,get(decisions)).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(2));
        jdbc.sql("update classes set ended_at=now()-interval '91 days' where id=?").param(classId).update();
        request(tutor,get(versions)).andExpect(status().isNotFound());
        request(parent,get(decisions)).andExpect(status().isNotFound());
    }
}
