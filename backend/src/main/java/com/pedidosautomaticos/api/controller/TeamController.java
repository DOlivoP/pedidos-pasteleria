package com.pedidosautomaticos.api.controller;

import com.pedidosautomaticos.api.dto.team.AddMemberInput;
import com.pedidosautomaticos.api.dto.team.RoleInput;
import com.pedidosautomaticos.api.dto.team.TeamMemberResponse;
import com.pedidosautomaticos.api.security.Roles;
import com.pedidosautomaticos.api.service.TeamService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/team")
@Tag(name = "Equipo")
@SecurityRequirement(name = "bearer")
public class TeamController {

    private final TeamService team;

    public TeamController(TeamService team) {
        this.team = team;
    }

    @GetMapping
    @Operation(summary = "Quién está en el equipo. El contacto de cada persona solo lo ve la dueña")
    public List<TeamMemberResponse> list() {
        return team.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(Roles.OWNER_ONLY)
    @Operation(summary = "Agrega a alguien al equipo. Solo la dueña. 409 si su contacto ya tiene cuenta")
    public TeamMemberResponse add(@Valid @RequestBody AddMemberInput input) {
        return team.add(input);
    }

    @PutMapping("/{id}/role")
    @PreAuthorize(Roles.OWNER_ONLY)
    @Operation(summary = "Cambia el rol. Solo la dueña. 409 si la pastelería se quedaría sin dueña")
    public TeamMemberResponse changeRole(@PathVariable UUID id, @Valid @RequestBody RoleInput input) {
        return team.changeRole(id, input.role());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize(Roles.OWNER_ONLY)
    @Operation(summary = "Quita a alguien del equipo. Solo la dueña. Sus pedidos y pagos conservan su nombre")
    public void remove(@PathVariable UUID id) {
        team.remove(id);
    }
}
