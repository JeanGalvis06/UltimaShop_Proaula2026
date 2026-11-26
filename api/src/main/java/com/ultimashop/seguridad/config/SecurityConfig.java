package com.ultimashop.seguridad.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.core.session.SessionRegistryImpl;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.LoginUrlAuthenticationEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.session.HttpSessionEventPublisher;
import org.springframework.security.web.util.matcher.AntPathRequestMatcher;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final RestAuthenticationEntryPoint entryPointApi;
    private final RestAccessDeniedHandler deniedApi;
    private final LoginRateLimitFilter loginRateLimitFilter;

    public SecurityConfig(RestAuthenticationEntryPoint entryPointApi, RestAccessDeniedHandler deniedApi,
                          LoginRateLimitFilter loginRateLimitFilter) {
        this.entryPointApi = entryPointApi;
        this.deniedApi = deniedApi;
        this.loginRateLimitFilter = loginRateLimitFilter;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, SessionRegistry sessionRegistry) throws Exception {
        var api = AntPathRequestMatcher.antMatcher("/api/**");

        http
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/css/**", "/js/**", "/actuator/health", "/error").permitAll()
                .requestMatchers("/login", "/registro", "/recuperar", "/recuperar/restablecer", "/invitacion").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/auth/csrf", "/movil", "/movil/**").permitAll()

                // ADMIN gestiona usuarios; la operación comercial es exclusiva de EMPRENDEDOR.
                .requestMatchers("/usuarios/**", "/api/usuarios/**").hasRole("ADMIN")
                .requestMatchers("/perfil/**", "/api/perfil/**").hasAnyRole("ADMIN", "EMPRENDEDOR")
                .requestMatchers("/", "/modulos").hasAnyRole("ADMIN", "EMPRENDEDOR")

                .requestMatchers("/api/productos", "/api/productos/**",
                        "/api/servicios", "/api/servicios/**", "/api/suscripciones/**",
                        "/api/variantes", "/api/variantes/**",
                        "/api/compras", "/api/compras/**",
                        "/api/ventas", "/api/ventas/**",
                        "/api/movimientos", "/api/movimientos/**",
                        "/api/dashboard", "/api/resumen").hasRole("EMPRENDEDOR")

                .requestMatchers("/dashboard", "/inventario", "/inventario/**",
                        "/servicios", "/servicios/**", "/variantes", "/variantes/**",
                        "/compras", "/compras/**", "/ventas", "/ventas/**",
                        "/movimientos", "/movimientos/**")
                        .hasRole("EMPRENDEDOR")

                .anyRequest().authenticated()
            )
            .exceptionHandling(ex -> ex
                .defaultAuthenticationEntryPointFor(entryPointApi, api)
                .defaultAccessDeniedHandlerFor(deniedApi, api)
                .defaultAuthenticationEntryPointFor(
                        new LoginUrlAuthenticationEntryPoint("/login"),
                        request -> !api.matches(request))
            )
            .formLogin(form -> form
                .loginPage("/login")
                .defaultSuccessUrl("/", true)
                .permitAll()
            )
            .logout(logout -> logout
                .logoutUrl("/logout")
                .logoutSuccessUrl("/login?logout")
                .invalidateHttpSession(true)
                .clearAuthentication(true)
                .deleteCookies("JSESSIONID")
            )
            .sessionManagement(session -> session
                .sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED)
                .maximumSessions(100)
                .maxSessionsPreventsLogin(false)
                .expiredUrl("/login?logout")
                .sessionRegistry(sessionRegistry)
            )
            .securityContext(context -> context
                .securityContextRepository(new HttpSessionSecurityContextRepository())
            )
            // Los formularios de escritorio se reutilizan dentro de un iframe del mismo origen.
            .headers(headers -> headers.frameOptions(frame -> frame.sameOrigin()))
            .addFilterBefore(loginRateLimitFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public SessionRegistry sessionRegistry() {
        return new SessionRegistryImpl();
    }

    @Bean
    public static HttpSessionEventPublisher httpSessionEventPublisher() {
        return new HttpSessionEventPublisher();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
