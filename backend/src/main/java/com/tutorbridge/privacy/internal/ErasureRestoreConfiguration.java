package com.tutorbridge.privacy.internal;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.SchedulingConfigurer;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

@Configuration(proxyBeanMethods=false)
class ErasureRestoreConfiguration {
    @Bean com.tutorbridge.privacy.web.ErasureRestoreFilter erasureRestoreFilter(ErasureRestoreGate gate) {
        return new com.tutorbridge.privacy.web.ErasureRestoreFilter(gate);
    }
    @Bean ThreadPoolTaskScheduler erasureGatedTaskScheduler(ErasureRestoreGate gate) {
        var scheduler=new ThreadPoolTaskScheduler();
        scheduler.setPoolSize(2);
        scheduler.setThreadNamePrefix("erasure-gated-");
        scheduler.setTaskDecorator(gate::guard);
        return scheduler;
    }
    @Bean SchedulingConfigurer erasureGatedScheduling(ThreadPoolTaskScheduler erasureGatedTaskScheduler) {
        return registrar -> registrar.setTaskScheduler(erasureGatedTaskScheduler);
    }
}
