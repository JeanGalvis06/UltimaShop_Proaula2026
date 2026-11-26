package com.ultimashop.seguridad.web;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/** La compilación Vue se publica en static/movil; las operaciones siguen protegidas. */
@Controller
public class MovilSpaController {
    @GetMapping({"/movil", "/movil/"})
    public String inicio() {
        return "forward:/movil/index.html";
    }
}
