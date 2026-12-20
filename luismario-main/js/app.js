(function (root) {
  var E = root.ImpulsaEngine;
  var PAGE = 6;
  var session = null;
  var db = null;
  var ui = { page: 1, q: "", report: "cobranzas" };
  var toastTimer = 0;
  var movesPage = 1;
  var PANEL_KEY = "impulsa.panel";
  var booted = false;

  var ROUTES = [
    { href: "#/dashboard", label: "Dashboard", group: "Operación", icon: "home" },
    { href: "#/clientes", label: "Clientes", group: "Operación", icon: "users" },
    { href: "#/avales", label: "Avales", group: "Operación", icon: "shield" },
    { href: "#/prestamos", label: "Préstamos", group: "Operación", icon: "file" },
    { href: "#/cobranzas", label: "Cobranzas", group: "Operación", icon: "coin" },
    { href: "#/caja", label: "Caja y capital", group: "Capital", icon: "safe" },
    { href: "#/inversionistas", label: "Inversionistas", group: "Capital", icon: "trend" },
    { href: "#/reportes", label: "Reportes", group: "Análisis", icon: "chart" },
    { href: "#/ranking-mora", label: "Ranking de mora", group: "Análisis", icon: "alert" },
  ];

  function $(id) {
    return document.getElementById(id);
  }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function money(n) {
    return (E ? E.money(n) : Math.round(Number(n || 0) * 100) / 100);
  }
  function sol(n) {
    var cfg = db && E.cfgOf(db);
    var sym = (cfg && cfg.simbolo) || "S/";
    return (
      sym +
      " " +
      money(n).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    );
  }
  function parseRoute(hash) {
    var h = String(hash || location.hash || "#/dashboard").replace(/^#/, "") || "/dashboard";
    if (h.charAt(0) !== "/") h = "/" + h;
    return h.split("?")[0];
  }
  function today() {
    return E.todayKey();
  }
  function clienteOf(id) {
    return E.find(db.clientes, id) || { nombres: "", apellidos: "—", dni: "" };
  }
  function avalOf(id) {
    return E.find(db.avales, id);
  }
  function invOf(id) {
    return E.find(db.inversionistas, id) || { nombres: "", apellidos: "—" };
  }
  function person(row) {
    return E.fullName(row) || "—";
  }
  function showMail(s) {
    var v = String(s || "").trim();
    return v ? v.toUpperCase() : "—";
  }
  function hitsQ(q, blob) {
    if (!q) return true;
    return foldQ(blob).indexOf(q) !== -1;
  }
  function matchQ(row, q) {
    return hitsQ(q, searchBlob(row));
  }
  function searchBlob(row) {
    if (!row) return "";
    var parts = [JSON.stringify(row)];
    if (row.clienteId) parts.push(clienteSearchBlob(clienteOf(row.clienteId)));
    if (row.prestamoId) parts.push(prestamoSearchBlob(E.find(db.prestamos, row.prestamoId)));
    if (row.avalId) parts.push(avalSearchBlob(avalOf(row.avalId)));
    if (row.cuotaId) {
      var cu = E.find(db.cuotas, row.cuotaId);
      if (cu) parts.push(prestamoSearchBlob(E.find(db.prestamos, cu.prestamoId)));
    }
    if (row.inversionistaId) parts.push(invSearchBlob(invOf(row.inversionistaId)));
    if (row.origenId) {
      var cobOrigen = E.find(db.cobranzas, row.origenId);
      if (cobOrigen) {
        parts.push(cobOrigen.codigo, prestamoSearchBlob(E.find(db.prestamos, cobOrigen.prestamoId)), clienteSearchBlob(clienteOf(cobOrigen.clienteId)));
      }
      parts.push(prestamoSearchBlob(E.find(db.prestamos, row.origenId)));
    }
    return parts.join(" ");
  }
  function clienteSearchBlob(c) {
    if (!c || !c.id) return "";
    var av = (db.avales || []).filter(function (a) {
      return String(a.clienteId) === String(c.id);
    });
    var pre = (db.prestamos || []).filter(function (p) {
      return String(p.clienteId) === String(c.id);
    });
    var cob = (db.cobranzas || []).filter(function (x) {
      return String(x.clienteId) === String(c.id);
    });
    return [
      c.dni,
      c.nombres,
      c.apellidos,
      c.celular,
      c.ref1Telefono,
      c.correo,
      av.map(function (a) {
        return [a.dni, a.nombres, a.apellidos].join(" ");
      }).join(" "),
      pre.map(function (p) {
        return p.codigo;
      }).join(" "),
      cob.map(function (x) {
        return x.codigo;
      }).join(" "),
    ].join(" ");
  }
  function avalSearchBlob(a) {
    if (!a || !a.id) return "";
    var cli = clienteOf(a.clienteId);
    var pre = (db.prestamos || []).filter(function (p) {
      return String(p.avalId) === String(a.id) || String(p.clienteId) === String(a.clienteId);
    });
    return [a.dni, a.nombres, a.apellidos, a.celular, a.direccion, a.parentesco, cli.dni, cli.nombres, cli.apellidos]
      .concat(
        pre.map(function (p) {
          return p.codigo;
        })
      )
      .join(" ");
  }
  function prestamoSearchBlob(p) {
    if (!p || !p.id) return "";
    var cli = clienteOf(p.clienteId);
    var av = avalOf(p.avalId);
    return [p.codigo, p.id, p.estado, cli.dni, cli.nombres, cli.apellidos, av && av.dni, av && av.nombres, av && av.apellidos].join(" ");
  }
  function invSearchBlob(i) {
    if (!i || !i.id) return "";
    return [i.dni, i.nombres, i.apellidos, i.celular, i.direccion].join(" ");
  }
  function icon(name) {
    var p = {
      home: '<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z"/>',
      users: '<path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="9.5" cy="7" r="3.5"/><path d="M20 8a3 3 0 1 1 0 6"/><path d="M22 21v-2a3.5 3.5 0 0 0-2.6-3.4"/>',
      shield: '<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"/>',
      file: '<path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v6h6"/>',
      coin: '<circle cx="12" cy="12" r="8"/><path d="M12 7v10M9.5 9.5c.6-.8 1.5-1.2 2.5-1.2 1.6 0 2.8 1 2.8 2.4 0 3.3-5.3 1.6-5.3 4.2 0 1.3 1.2 2.3 2.8 2.3 1.1 0 2-.5 2.5-1.3"/>',
      safe: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18"/><circle cx="12" cy="15" r="2.2"/>',
      trend: '<path d="M4 16l5-5 4 3 7-8"/><path d="M14 6h6v6"/>',
      chart: '<path d="M4 19V5M4 19h16"/><path d="M8 15v-4M12 15V8M16 15v-7"/>',
      alert: '<path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.3 4.3 2.8 17.2A2 2 0 0 0 4.5 20h15a2 2 0 0 0 1.7-2.8L13.7 4.3a2 2 0 0 0-3.4 0z"/>',
      gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M5 12H3M21 12h-2M6.2 6.2l1.4 1.4M16.4 16.4l1.4 1.4M17.8 6.2l-1.4 1.4M7.6 16.4 6.2 17.8"/>',
    };
    return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (p[name] || p.home) + "</svg>";
  }
  function badge(estado) {
    var map = {
      activo: "ok",
      pagada: "ok",
      cancelado: "navy",
      pendiente: "gold",
      parcial: "gold",
      vencido: "bad",
      inactivo: "mute",
      anulado: "mute",
      refinanciado: "navy",
    };
    return '<span class="if-badge is-' + (map[estado] || "navy") + '">' + esc(estado || "—") + "</span>";
  }
  function empty(text) {
    return '<p class="empty">' + esc(text || "No hay registros.") + "</p>";
  }
  function pager(total, page) {
    var pages = Math.max(1, Math.ceil((total || 0) / PAGE));
    if (page > pages) page = pages;
    if (page < 1) page = 1;
    if (!total) return "";
    var from = (page - 1) * PAGE + 1;
    var to = Math.min(page * PAGE, total);
    var start = Math.max(1, page - 2);
    var end = Math.min(pages, start + 4);
    start = Math.max(1, end - 4);
    var nums = "";
    var i;
    for (i = start; i <= end; i += 1) {
      nums +=
        '<button type="button" class="page-btn' +
        (i === page ? " is-on" : "") +
        '" data-act="page" data-page="' +
        i +
        '">' +
        i +
        "</button>";
    }
    return (
      '<div class="if-pager"><span class="if-pager-meta">' +
      from +
      "–" +
      to +
      " de " +
      total +
      '</span><div class="if-pager-nav"><button type="button" class="page-btn" data-act="page" data-page="' +
      (page - 1) +
      '"' +
      (page <= 1 ? " disabled" : "") +
      ">Anterior</button>" +
      nums +
      '<button type="button" class="page-btn" data-act="page" data-page="' +
      (page + 1) +
      '"' +
      (page >= pages ? " disabled" : "") +
      ">Siguiente</button></div></div>"
    );
  }
  function slice(list) {
    var pages = Math.max(1, Math.ceil((list.length || 0) / PAGE));
    if (ui.page > pages) ui.page = pages;
    if (ui.page < 1) ui.page = 1;
    var start = (ui.page - 1) * PAGE;
    return list.slice(start, start + PAGE);
  }
  function byName(list) {
    return (list || []).slice().sort(function (a, b) {
      var aa = String((a && a.apellidos) || "") + " " + String((a && a.nombres) || "");
      var bb = String((b && b.apellidos) || "") + " " + String((b && b.nombres) || "");
      return aa.localeCompare(bb, "es", { sensitivity: "base" });
    });
  }
  function byDate(list, key) {
    return (list || []).slice().sort(function (a, b) {
      return String((b && b[key]) || "").localeCompare(String((a && a[key]) || ""));
    });
  }
  function navHtml(current) {
    var html = "";
    var last = "";
    ROUTES.forEach(function (r) {
      if (r.group !== last) {
        html += '<p class="nav-label">' + esc(r.group) + "</p>";
        last = r.group;
      }
      var path = r.href.replace("#", "");
      html +=
        '<a href="' +
        r.href +
        '" class="' +
        (current === path ? "on" : "") +
        '">' +
        icon(r.icon) +
        "<span>" +
        esc(r.label) +
        "</span></a>";
    });
    return html;
  }
  function swalOn() {
    return typeof root.Swal !== "undefined";
  }
  function swalBase(extra) {
    return Object.assign(
      {
        confirmButtonColor: "#123D78",
        cancelButtonColor: "#6b7380",
        background: "#fff",
        color: "#1b1f24",
        buttonsStyling: true,
      },
      extra || {}
    );
  }
  function toast(msg, kind) {
    if (swalOn()) {
      return root.Swal.fire(
        swalBase({
          toast: true,
          position: "top-end",
          icon: kind === "bad" ? "error" : kind === "info" ? "info" : kind === "warn" ? "warning" : "success",
          title: msg,
          showConfirmButton: false,
          timer: 3200,
          timerProgressBar: true,
        })
      );
    }
    var el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.className = "toast show" + (kind ? " is-" + kind : "");
    el.hidden = false;
    root.clearTimeout(toastTimer);
    toastTimer = root.setTimeout(function () {
      el.classList.remove("show");
      el.hidden = true;
    }, 2800);
  }
  function ask(opts) {
    opts = opts || {};
    if (swalOn()) {
      return root.Swal.fire(
        swalBase({
          icon: opts.icon || "warning",
          title: opts.title || "Confirmar",
          text: opts.text || "",
          showCancelButton: !opts.hideCancel,
          confirmButtonText: opts.ok || "Confirmar",
          cancelButtonText: opts.cancel || "Cancelar",
          confirmButtonColor: opts.danger ? "#DC3545" : "#123D78",
        })
      ).then(function (r) {
        return !!(r && r.isConfirmed);
      });
    }
    return new Promise(function (resolve) {
      var box = $("swal");
      $("swal-title").textContent = opts.title || "Confirmar";
      $("swal-text").textContent = opts.text || "";
      $("swal-ok").textContent = opts.ok || "Confirmar";
      $("swal-cancel").hidden = !!opts.hideCancel;
      $("swal-cancel").textContent = opts.cancel || "Cancelar";
      box.hidden = false;
      box.classList.add("open");
      document.body.classList.add("swal-on");
      function done(val) {
        box.hidden = true;
        box.classList.remove("open");
        document.body.classList.remove("swal-on");
        $("swal-ok").onclick = null;
        $("swal-cancel").onclick = null;
        resolve(val);
      }
      $("swal-ok").onclick = function () {
        done(true);
      };
      $("swal-cancel").onclick = function () {
        done(false);
      };
    });
  }
  function swalOk(title, text) {
    if (swalOn()) {
      return root.Swal.fire(swalBase({ icon: "success", title: title, text: text || "", confirmButtonText: "Entendido" }));
    }
    toast(title);
    return Promise.resolve();
  }
  function welcomeAfterLogin() {
    var s = db && E ? E.kpis(db) : {};
    var html =
      '<p class="if-welcome-lead">Ingresó como Administrador. Resumen de la cartera:</p>' +
      '<div class="if-welcome-grid">' +
      '<div><span>Caja</span><b>' +
      esc(sol(s.capitalDisponible || 0)) +
      "</b></div><div><span>En la calle</span><b>" +
      esc(sol(s.capitalPrestado || 0)) +
      "</b></div><div><span>Clientes</span><b>" +
      esc(String(s.clientes || 0)) +
      "</b></div><div><span>Inversionistas</span><b>" +
      esc(String(s.inversionistasActivos || 0)) +
      "</b></div></div>";
    if (swalOn()) {
      return root.Swal.fire(
        swalBase({
          icon: "success",
          title: "Bienvenido",
          html: html,
          confirmButtonText: "Entendido",
          backdrop: "rgba(9, 38, 83, 0.32)",
          width: 520,
        })
      );
    }
    toast("Bienvenido");
    return Promise.resolve();
  }
  function swalErr(msg) {
    if (swalOn()) {
      return root.Swal.fire(swalBase({ icon: "error", title: "No se pudo completar", text: msg || "", confirmButtonText: "Revisar" }));
    }
    toast(msg, "bad");
    return Promise.resolve();
  }
  function swalInfo(title, text) {
    if (swalOn()) {
      return root.Swal.fire(swalBase({ icon: "info", title: title, text: text || "", confirmButtonText: "Entendido" }));
    }
    toast(title, "info");
    return Promise.resolve();
  }
  function openModal(title, kicker, html) {
    $("form-title").textContent = title;
    $("form-kicker").textContent = kicker || "Impulsa Financiera";
    $("form-body").innerHTML = html;
    $("form-modal").classList.add("open");
    document.body.style.overflow = "hidden";
      root.setTimeout(function () {
      var first = document.querySelector("#form-body input:not([readonly]):not([type=hidden]), #form-body select, #form-body textarea");
      if (first) first.focus();
      }, 40);
    }
  function modalActions(okLabel) {
    return (
      '<div class="form-actions"><button type="button" class="tool-btn tool-btn-ghost" data-act="modal-close">Cancelar</button><button type="submit" class="tool-btn tool-btn-dark">' +
      esc(okLabel) +
      "</button></div>"
    );
  }
  function modalCloseBar(extra) {
      return (
      '<div class="form-actions">' +
      (extra || "") +
      '<button type="button" class="tool-btn tool-btn-dark" data-act="modal-close">Cerrar</button></div>'
    );
  }
  function closeModal() {
    $("form-modal").classList.remove("open");
    document.body.style.overflow = "";
    $("form-body").innerHTML = "";
  }
  function formVal(form) {
    var data = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name) return;
      if (el.type === "checkbox") data[el.name] = el.checked;
      else data[el.name] = el.value;
    });
    return data;
  }
  function field(name, label, type, value, extra) {
    extra = extra || {};
    var isMail = name === "correo" || type === "email";
    var cap =
      isMail || type === "text" || type === "textarea" || !type
        ? ' autocapitalize="characters" spellcheck="false"'
        : "";
    if (isMail) value = String(value == null ? "" : value).toUpperCase();
    else if ((type === "text" || type === "textarea" || !type) && name !== "dni") {
      value = String(value == null ? "" : value).toLocaleUpperCase("es-PE");
    }
    var req = extra.required ? " required" : "";
    if (type === "select") {
      var opts = (extra.options || [])
        .map(function (o) {
          var v = typeof o === "string" ? o : o.id;
          var t = typeof o === "string" ? o : o.label;
          return '<option value="' + esc(v) + '"' + (String(value) === String(v) ? " selected" : "") + ">" + esc(t) + "</option>";
        })
        .join("");
      var lock = extra.disabled || extra.readonly;
      return (
        '<label class="form-field"><span>' +
        esc(label) +
        (extra.required ? " *" : "") +
        "</span><select name=\"" +
        esc(name) +
        '"' +
        req +
        (lock ? " disabled" : "") +
        ">" +
        opts +
        "</select>" +
        (lock
          ? '<input type="hidden" name="' + esc(name) + '" value="' + esc(value == null ? "" : value) + '" />'
          : "") +
        "</label>"
      );
    }
    if (type === "textarea") {
      return (
        '<label class="form-field form-wide"><span>' +
        esc(label) +
        "</span><textarea name=\"" +
        esc(name) +
        '"' +
        cap +
        ' rows="3">' +
        esc(value || "") +
        "</textarea></label>"
      );
    }
    if (type === "check") {
      return (
        '<label class="form-check"><input type="checkbox" name="' +
        esc(name) +
        '"' +
        (value ? " checked" : "") +
        " /><span>" +
        esc(label) +
        "</span></label>"
      );
    }
    return (
      '<label class="form-field"><span>' +
      esc(label) +
      (extra.required ? " *" : "") +
      '</span><input name="' +
      esc(name) +
      '" type="' +
      (type || "text") +
      '" value="' +
      esc(value == null ? "" : value) +
      '"' +
      req +
      (extra.maxlength ? ' maxlength="' + extra.maxlength + '"' : "") +
      (extra.placeholder ? ' placeholder="' + esc(extra.placeholder) + '"' : "") +
      (extra.step ? ' step="' + extra.step + '"' : "") +
      (extra.min != null ? ' min="' + extra.min + '"' : "") +
      (extra.readonly || extra.disabled ? " readonly" : "") +
      cap +
      " /></label>"
    );
  }
  function table(cols, rows, foot) {
    if (!rows.length) return empty("No hay información para mostrar.");
    return (
      '<div class="table-wrap if-table-wrap"><table class="admin-table if-table"><thead><tr>' +
      cols
        .map(function (c) {
          return "<th>" + esc(c.label || " ") + "</th>";
        })
        .join("") +
      "</tr></thead><tbody>" +
      rows
        .map(function (r) {
          return (
            "<tr>" +
            cols
              .map(function (c) {
                var label = c.label || "Acción";
                return (
                  '<td data-label="' +
                  esc(label) +
                  '">' +
                  (c.html ? r[c.key] : esc(r[c.key] == null ? "" : r[c.key])) +
                  "</td>"
                );
              })
              .join("") +
            "</tr>"
          );
        })
        .join("") +
      "</tbody>" +
      (foot
        ? "<tfoot><tr class='foot'>" +
          cols
            .map(function (c) {
              return "<td data-label=\"" + esc(c.label || "") + "\">" + (foot[c.key] != null ? foot[c.key] : "") + "</td>";
            })
            .join("") +
          "</tr></tfoot>"
        : "") +
      "</table></div>"
    );
  }
  function bars(items, key) {
    key = key || "valor";
    var max = 1;
    items.forEach(function (it) {
      if (Number(it[key] || 0) > max) max = Number(it[key] || 0);
    });
    return (
      '<div class="if-bars">' +
      items
        .map(function (it) {
          var h = Math.round((Number(it[key] || 0) / max) * 100);
          return (
            '<div class="if-bar" title="' +
            esc(sol(it[key])) +
            '"><span style="height:' +
            h +
            '%"></span><small>' +
            esc(it.label) +
            "</small></div>"
          );
        })
        .join("") +
      "</div>"
    );
  }
  function dualBars(items) {
    var max = 1;
    items.forEach(function (it) {
      max = Math.max(max, Number(it.ingresos || 0), Number(it.egresos || 0));
    });
            return (
      '<div class="if-bars is-dual">' +
      items
        .map(function (it) {
          return (
            '<div class="if-dual"><div class="if-col in" style="height:' +
            Math.round((Number(it.ingresos || 0) / max) * 100) +
            '%"></div><div class="if-col out" style="height:' +
            Math.round((Number(it.egresos || 0) / max) * 100) +
            '%"></div><small>' +
            esc(it.label) +
            "</small></div>"
          );
        })
        .join("") +
      "</div>"
    );
  }
  function donut(items) {
    var total = items.reduce(function (a, it) {
      return a + Number(it.valor || 0);
    }, 0) || 1;
    var colors = ["#092653", "#123D78", "#D4A52C", "#F0D47A", "#16A36A", "#DC3545"];
    var r = 42;
    var c = 2 * Math.PI * r;
    var off = 0;
    var rings = items
      .map(function (it, i) {
        var len = (Number(it.valor || 0) / total) * c;
        var html =
          '<circle cx="50" cy="50" r="' +
          r +
          '" fill="none" stroke="' +
          colors[i % colors.length] +
          '" stroke-width="12" stroke-dasharray="' +
          len +
          " " +
          (c - len) +
          '" stroke-dashoffset="' +
          -off +
          '" transform="rotate(-90 50 50)"></circle>';
        off += len;
        return html;
      })
      .join("");
    return (
      '<div class="if-donut"><svg viewBox="0 0 100 100">' +
      rings +
      '</svg><ul>' +
      items
        .map(function (it, i) {
          return (
            "<li><i style='background:" +
            colors[i % colors.length] +
            "'></i>" +
            esc(it.label) +
            " <b>" +
            esc(sol(it.valor)) +
            "</b></li>"
          );
        })
        .join("") +
      "</ul></div>"
    );
  }
  function kpiCard(label, value, hint, tone) {
    return (
      '<article class="card kpi kpi-' +
      (tone || "navy") +
      '"><div class="kpi-top"><span>' +
      esc(label) +
      "</span></div><b>" +
      value +
      "</b><small>" +
      esc(hint || "") +
      "</small></article>"
    );
  }
  function pageHead(kicker, title, sub, actions) {
    return (
      '<header class="page-head if-head"><div><p class="kicker">' +
      esc(kicker) +
      '</p><h1 class="h1">' +
      esc(title) +
      '</h1><p class="sub">' +
      esc(sub) +
      "</p></div>" +
      (actions || "") +
      "</header>"
    );
  }

  function isBusy(err) {
    return !!(root.ImpulsaApi && root.ImpulsaApi.isBusy && root.ImpulsaApi.isBusy(err));
  }
  function reload() {
    return root.ImpulsaApi.sync(session).then(function (pack) {
      db = pack;
      paintApiBar(null);
      return db;
    }).catch(function (err) {
      return root.ImpulsaApi.loadLocal().then(function (pack) {
        if (pack) db = pack;
        if (isBusy(err) || (err && err.offline)) {
          paintApiBar(null);
          return db;
        }
        paintApiBar(err);
        throw err;
      });
    });
  }
  function paintApiBar(err) {
    var bar = $("api-bar");
    if (!bar) return;
    if (!root.ImpulsaApi.usesRemote() || !err || isBusy(err)) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    var text = $("api-bar-text");
    if (text) text.textContent = (err && err.message) || "No se pudo sincronizar con Code.gs.";
  }
  var runBusy = {};
  function run(action, payload) {
    var key = action + ":" + JSON.stringify(payload || {});
    if (runBusy[key]) return runBusy[key];
    runBusy[key] = root.ImpulsaApi.call(action, payload, session)
      .then(function (res) {
        if ((action === "login" || action === "setupAdmin") && res && res.data && res.data.id) {
          session = res.data;
        }
        if (res && res.db) db = res.db;
        else if (root.ImpulsaApi.cacheDb()) db = root.ImpulsaApi.cacheDb();
        paintApiBar(null);
        return res;
      })
      .catch(function (err) {
        if (isBusy(err) && root.ImpulsaApi.cacheDb()) db = root.ImpulsaApi.cacheDb();
        throw err;
      })
      .finally(function () {
        delete runBusy[key];
      });
    return runBusy[key];
  }
  function actErr(err) {
    if (isBusy(err)) {
      toast("Se mantienen los datos actuales. Intente otra vez en un momento.");
      return;
    }
    swalErr((err && err.message) || "No se pudo completar.");
  }

  function overdue() {
    var todayKey = today();
    return (db.cuotas || []).filter(function (c) {
      return E.cuotaSaldo(c) > 0.009 && String(c.fechaVencimiento || "") < todayKey;
    });
  }
  function addDayKey(key, n) {
    var iso = E.limaDate ? E.limaDate(key) : String(key || "").slice(0, 10);
    var p = String(iso || "").split("-");
    if (p.length !== 3) return key;
    var dt = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + Number(n || 0));
    var m = String(dt.getMonth() + 1);
    var d = String(dt.getDate());
    if (m.length < 2) m = "0" + m;
    if (d.length < 2) d = "0" + d;
    return dt.getFullYear() + "-" + m + "-" + d;
  }
  function cobrosCerca() {
    var hoy = today();
    var hasta = addDayKey(hoy, 3);
    return (db.cuotas || [])
      .filter(function (c) {
        if (!c || E.cuotaSaldo(c) <= 0.009) return false;
        var f = String(c.fechaVencimiento || "").slice(0, 10);
        return f && f <= hasta;
      })
      .sort(function (a, b) {
        return String(a.fechaVencimiento || "").localeCompare(String(b.fechaVencimiento || ""));
      });
  }
  function etiquetaCobro(c) {
    var hoy = today();
    var f = String(c.fechaVencimiento || "").slice(0, 10);
    if (f < hoy) return "Vencida";
    if (f === hoy) return "Hoy";
    if (f === addDayKey(hoy, 1)) return "Mañana";
    return "El " + fmtDate(f);
  }
  function notifyPerm() {
    return root.Notification && root.Notification.permission;
  }
  function enableDesktopNotices() {
    if (!root.Notification) return Promise.resolve(false);
    if (Notification.permission === "granted") return Promise.resolve(true);
    if (Notification.permission === "denied") return Promise.resolve(false);
    return Notification.requestPermission().then(function (p) {
      return p === "granted";
    });
  }
  function showDesktopNotice(title, body, tag) {
    if (!root.Notification || Notification.permission !== "granted") return;
    var opts = {
      body: body,
      tag: tag || "impulsa-cobro",
      icon: "JL.jpeg",
      badge: "JL.jpeg",
      lang: "es-PE",
      requireInteraction: true,
    };
    if (root.navigator && root.navigator.serviceWorker) {
      root.navigator.serviceWorker.ready
        .then(function (reg) {
          if (reg && reg.showNotification) return reg.showNotification(title, opts);
          throw new Error("no-sw");
            })
            .catch(function () {
          try {
            new Notification(title, opts);
          } catch (err) {}
        });
    } else {
      try {
        new Notification(title, opts);
    } catch (err) {}
    }
  }
  function alertDesktopCobros() {
    if (notifyPerm() !== "granted") return;
    var hoy = today();
    var list = cobrosCerca();
    if (!list.length) return;
    var stamp = list
      .map(function (c) {
        return c.id + ":" + String(c.fechaVencimiento || "").slice(0, 10);
      })
      .sort()
      .join("|");
    var key = "impulsa.avisoCobros." + hoy;
    try {
      if (root.localStorage && root.localStorage.getItem(key) === stamp) return;
      root.localStorage.setItem(key, stamp);
    } catch (err) {}
    var vencidas = list.filter(function (c) {
      return String(c.fechaVencimiento || "") < hoy;
    });
    var proximas = list.filter(function (c) {
      return String(c.fechaVencimiento || "") >= hoy;
    });
    function linea(c) {
      var p = E.find(db.prestamos, c.prestamoId) || {};
      return etiquetaCobro(c) + ": " + person(clienteOf(p.clienteId)) + " · " + sol(E.cuotaSaldo(c));
    }
    if (proximas.length) {
      showDesktopNotice(
        proximas.length === 1 ? "Cobro que se acerca" : proximas.length + " cobros que se acercan",
        proximas.slice(0, 4).map(linea).join("\n"),
        "impulsa-prox-" + hoy
      );
    }
    if (vencidas.length) {
      showDesktopNotice(
        vencidas.length === 1 ? "Cobro vencido" : vencidas.length + " cobros vencidos",
        vencidas.slice(0, 4).map(linea).join("\n"),
        "impulsa-venc-" + hoy
      );
    }
  }

  function fmtDate(s) {
    var str = String(s || "").trim();
    if (!str) return "—";
    var iso = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return iso[3] + "-" + iso[2];
    var pe = str.match(/^(\d{2})-(\d{2})-(\d{4})/);
    if (pe) return pe[1] + "-" + pe[2];
    return str;
  }
  function fmtStamp(s) {
    var str = String(s || "").trim();
    if (!str) return "—";
    var pe = str.match(/^(\d{2})-(\d{2})-(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (pe) return pe[1] + "-" + pe[2] + "-" + pe[3] + (pe[4] ? " " + pe[4] + ":" + pe[5] : "");
    var iso = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
    if (iso) return iso[3] + "-" + iso[2] + "-" + iso[1] + (iso[4] ? " " + iso[4] + ":" + iso[5] : "");
    return str;
  }
  function fmtWhen(fecha, hora) {
    var str = String(fecha || "").trim();
    var pe = str.match(/^(\d{2})-(\d{2})-(\d{4})(?:[ T](\d{2}):(\d{2}))?/);
    if (pe) return pe[1] + "-" + pe[2] + (pe[4] ? " " + pe[4] + ":" + pe[5] : hora ? " " + String(hora).slice(0, 5) : "");
    var d = fmtDate(fecha);
    var h = String(hora || "").slice(0, 5);
    if (!h) {
      var t = str.match(/T(\d{2}):(\d{2})/);
      if (t) h = t[1] + ":" + t[2];
    }
    return h ? d + " " + h : d;
  }
  function triLetras(n) {
    var u = ["", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve"];
    var d10 = ["diez", "once", "doce", "trece", "catorce", "quince", "dieciseis", "diecisiete", "dieciocho", "diecinueve"];
    var d = ["", "", "veinte", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
    var c = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];
    n = Math.floor(Math.abs(n));
    if (n === 0) return "";
    if (n === 100) return "cien";
    var parts = [];
    var cen = Math.floor(n / 100);
    var dos = n % 100;
    if (cen) parts.push(c[cen]);
    if (dos === 0) return parts.join(" ");
    if (dos < 10) parts.push(u[dos]);
    else if (dos < 20) parts.push(d10[dos - 10]);
    else if (dos < 30) parts.push(dos === 20 ? "veinte" : "veinti" + u[dos - 20]);
    else parts.push(d[Math.floor(dos / 10)] + (dos % 10 ? " y " + u[dos % 10] : ""));
    return parts.join(" ");
  }
  function enteroEnLetras(n) {
    n = Math.floor(Math.abs(Number(n) || 0));
    if (n === 0) return "cero";
    var mill = Math.floor(n / 1e6);
    var mil = Math.floor((n % 1e6) / 1000);
    var res = n % 1000;
    var parts = [];
    if (mill) parts.push(mill === 1 ? "un millon" : triLetras(mill) + " millones");
    if (mil) parts.push(mil === 1 ? "mil" : triLetras(mil).replace(/^uno$/, "un") + " mil");
    if (res) parts.push(triLetras(res));
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }
  function numeroEnLetras(monto) {
    var n = Math.abs(Number(monto) || 0);
    var entero = Math.floor(n + 1e-9);
    var cents = Math.round((n - entero) * 100);
    if (cents === 100) {
      entero += 1;
      cents = 0;
    }
    var words = entero === 1 ? "un" : enteroEnLetras(entero);
    var moneda = entero === 1 ? "sol" : "soles";
    var cc = (cents < 10 ? "0" : "") + cents;
    return (words + " con " + cc + "/100 " + moneda).toUpperCase();
  }
  function initials(row) {
    var n = person(row);
    var parts = n.split(/\s+/).filter(Boolean);
    var a = ((parts[0] && parts[0].charAt(0)) || "") + ((parts[1] && parts[1].charAt(0)) || "");
    return (a || "IF").toUpperCase();
  }
  function dashWho(row) {
    var colors = ["#092653", "#123D78", "#D4A52C", "#16A36A"];
    var n = person(row);
    var i = (n.charCodeAt(0) || 0) % colors.length;
    return (
      '<div class="dash-who"><span class="dash-ava" style="background:' +
      colors[i] +
      '">' +
      esc(initials(row)) +
      "</span><span>" +
      esc(n) +
      "</span></div>"
    );
  }
  function cajaHasta(fecha) {
    return (db.movimientosCaja || []).reduce(function (a, m) {
      if (!m || m.anulado || !m.fecha || m.fecha > fecha) return a;
      if (m.sentido === "ingreso") return money(a + Number(m.monto || 0));
      if (m.sentido === "egreso") return money(a - Number(m.monto || 0));
      return a;
    }, 0);
  }
  function keyOfDate(d) {
    var m = String(d.getMonth() + 1);
    var day = String(d.getDate());
    if (m.length < 2) m = "0" + m;
    if (day.length < 2) day = "0" + day;
    return d.getFullYear() + "-" + m + "-" + day;
  }
  function isoMonday(key) {
    var p = String(key || "").slice(0, 10).split("-").map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    var day = d.getDay() || 7;
    d.setDate(d.getDate() - (day - 1));
    return keyOfDate(d);
  }
  function isoWeekOf(key) {
    var p = String(key || "").slice(0, 10).split("-").map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    var day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    var year = d.getUTCFullYear();
    var jan1 = new Date(Date.UTC(year, 0, 1));
    var week = Math.ceil(((d - jan1) / 86400000 + 1) / 7);
    var meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
    return { year: year, week: week, month: meses[d.getUTCMonth()] };
  }
  function weekBuckets() {
    var monday = isoMonday(today());
    var out = [];
    var i;
    for (i = 7; i >= 0; i -= 1) {
      var from = E.addPeriod(monday, "diaria", -(i * 7));
      var to = E.addPeriod(from, "diaria", 6);
      var iso = isoWeekOf(from);
      var n = iso.week < 10 ? "0" + iso.week : String(iso.week);
      out.push({
        from: from,
        to: to,
        label: "S" + n + "\n" + iso.month + " " + iso.year,
      });
    }
    return out;
  }
  function inRange(fecha, from, to) {
    return !!fecha && fecha >= from && fecha <= to;
  }
  function dashWeekSeries() {
    return weekBuckets().map(function (w) {
      var cob = (db.cobranzas || []).reduce(function (a, c) {
        return !c || c.anulado || !inRange(c.fecha, w.from, w.to) ? a : money(a + Number(c.importe || 0));
      }, 0);
      var prest = (db.prestamos || []).reduce(function (a, p) {
        return !p || !inRange(p.fechaDesembolso, w.from, w.to) ? a : money(a + Number(p.capital || 0));
      }, 0);
      return { label: w.label, cobranzas: cob, prestamos: prest, caja: Math.max(0, cajaHasta(w.to)) };
    });
  }
  function groupedBars(items) {
    var max = 1;
    items.forEach(function (it) {
      max = Math.max(max, Number(it.cobranzas || 0), Number(it.prestamos || 0), Number(it.caja || 0));
    });
    function h(v) {
      v = Number(v || 0);
      if (v <= 0) return 0;
      return Math.max(6, Math.round((v / max) * 100));
    }
        return (
      '<div class="dash-bars">' +
      items
        .map(function (it) {
          return (
            '<div class="dash-bar-g" title="' +
            esc(String(it.label || "").replace("\n", " ") + " · Cobranzas " + sol(it.cobranzas) + " · Préstamos " + sol(it.prestamos) + " · Caja " + sol(it.caja)) +
            '"><span class="is-cob" style="height:' +
            h(it.cobranzas) +
            '%"></span><span class="is-pre" style="height:' +
            h(it.prestamos) +
            '%"></span><span class="is-caj" style="height:' +
            h(it.caja) +
            '%"></span><small>' +
            esc(it.label) +
            "</small></div>"
          );
        })
        .join("") +
      "</div>"
    );
  }
  function statusDonut(activos, pagados, atrasados) {
    var total = activos + pagados + atrasados;
    var items = [
      { label: "Activos", valor: activos, color: "#16A36A" },
      { label: "Pagados", valor: pagados, color: "#123D78" },
      { label: "Atrasados", valor: atrasados, color: "#DC3545" },
    ];
    var sum = total || 1;
    var r = 38;
    var c = 2 * Math.PI * r;
    var off = 0;
    var rings = items
      .map(function (it) {
        var len = (Number(it.valor || 0) / sum) * c;
        var html =
          '<circle cx="50" cy="50" r="' +
          r +
          '" fill="none" stroke="' +
          it.color +
          '" stroke-width="14" stroke-linecap="round" stroke-dasharray="' +
          len +
          " " +
          (c - len) +
          '" stroke-dashoffset="' +
          -off +
          '" transform="rotate(-90 50 50)"></circle>';
        off += len;
        return html;
      })
      .join("");
    return (
      '<div class="dash-donut"><div class="dash-donut-wrap"><svg viewBox="0 0 100 100">' +
      '<circle cx="50" cy="50" r="' +
      r +
      '" fill="none" stroke="#F5F7FA" stroke-width="14"></circle>' +
      rings +
      '</svg><div class="dash-donut-center"><b>' +
      total +
      "</b><small>préstamos</small></div></div><ul>" +
      items
        .map(function (it) {
          var pct = total ? Math.round((it.valor / total) * 100) : 0;
          return (
            "<li><i style='background:" +
            it.color +
            "'></i><span>" +
            esc(it.label) +
            "</span><b>" +
            it.valor +
            "</b><em>" +
            pct +
            "%</em></li>"
          );
        })
        .join("") +
      "</ul></div>"
    );
  }
  function renderDashboard() {
    if (ui.q) return renderBusqueda(ui.q);
    var s = E.kpis(db);
    var weeks = dashWeekSeries();
    var hoy = today();
    var prestamos = db.prestamos || [];
    var pagados = prestamos.filter(function (p) {
      return p.estado === "cancelado";
    }).length;
    var atrasados = prestamos.filter(function (p) {
      return p.estado === "vencido" || (p.estado === "activo" && (db.cuotas || []).some(function (c) {
        return c.prestamoId === p.id && E.cuotaSaldo(c) > 0.009 && String(c.fechaVencimiento || "") < hoy;
      }));
    }).length;
    var activosN = prestamos.filter(function (p) {
      return p.estado === "activo";
    }).length;
    function ym(key) {
      return String(key || "").slice(0, 7);
    }
    function nextYm(key) {
      var p = String(key || "").slice(0, 7).split("-").map(Number);
      var y = p[0];
      var m = p[1] + 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
      return y + "-" + (m < 10 ? "0" : "") + m;
    }
    function byVence(a, b) {
      return String(a.fechaVencimiento || "").localeCompare(String(b.fechaVencimiento || ""));
    }
    var mes = ym(hoy);
    var mesSig = nextYm(hoy);
    var pendientes = (db.cuotas || []).filter(function (c) {
      return E.cuotaSaldo(c) > 0.009;
    });
    var esteMes = pendientes.filter(function (c) {
      return ym(c.fechaVencimiento) === mes;
    }).sort(byVence);
    var otroMes = pendientes.filter(function (c) {
      return ym(c.fechaVencimiento) === mesSig;
    }).sort(byVence);
    var prox = esteMes.concat(otroMes).slice(0, 5);
    var ult = prestamos
      .slice()
      .sort(function (a, b) {
        return String(b.fechaDesembolso || "").localeCompare(String(a.fechaDesembolso || ""));
      })
      .slice(0, 5);
    var freq = { diaria: "días", semanal: "sem", quincenal: "quin", mensual: "mes" };
    return (
      '<div class="dash">' +
      '<header class="dash-head"><div><h1>Dashboard</h1><p>Resumen general de tu fondo de préstamos</p></div>' +
      '<div class="dash-actions"><button type="button" class="dash-btn dash-btn-navy" data-act="prestamo-new">+ Nuevo Préstamo</button>' +
      '<button type="button" class="dash-btn dash-btn-ok" data-act="cliente-new">+ Nuevo Cliente</button></div></header>' +
      '<div class="dash-kpis">' +
      '<article class="dash-kpi is-caja">' +
      "<span>Capital disponible<br>en caja</span><b>" +
      esc(sol(s.capitalDisponible)) +
      "</b><small>Saldo real de caja</small></article>" +
      '<article class="dash-kpi is-calle">' +
      "<span>Dinero en la calle<br>(colocado)</span><b>" +
      esc(sol(s.capitalPrestado)) +
      "</b><small>" +
      s.prestamosActivos +
      " préstamos activos</small></article>" +
      '<article class="dash-kpi is-cob">' +
      "<span>Cobranzas<br>esta semana</span><b>" +
      esc(sol(s.cobranzasSemana)) +
      "</b><small>Últimos 7 días</small></article>" +
      '<article class="dash-kpi is-cli">' +
      "<span>Clientes<br>activos</span><b>" +
      s.clientes +
      "</b><small>Total de clientes registrados</small></article></div>" +
      '<div class="dash-mid">' +
      '<section class="card dash-card"><div class="dash-card-h"><h2>Movimiento de caja</h2><small>Semana, mes y año</small></div>' +
      '<p class="dash-legend"><span><i class="is-cob"></i>Cobranzas</span><span><i class="is-pre"></i>Nuevos préstamos</span><span><i class="is-caj"></i>Capital disponible</span></p>' +
      groupedBars(weeks) +
      "</section>" +
      '<section class="card dash-card"><div class="dash-card-h"><h2>Estado de préstamos</h2></div>' +
      statusDonut(activosN, pagados, atrasados) +
      "</section></div>" +
      '<div class="dash-low">' +
      '<section class="card dash-card"><div class="dash-card-h"><h2>Próximas cobranzas</h2><small>Este mes y el siguiente</small></div>' +
      (prox.length
        ? table(
            [
              { key: "fecha", label: "Fecha" },
              { key: "cli", label: "Cliente", html: true },
              { key: "cuota", label: "Cuota" },
              { key: "estado", label: "Estado", html: true },
              { key: "act", label: "Acciones", html: true },
            ],
            prox.map(function (c) {
              var p = E.find(db.prestamos, c.prestamoId) || {};
              var late = String(c.fechaVencimiento || "") < hoy;
    return {
                fecha: fmtDate(c.fechaVencimiento),
                cli: dashWho(clienteOf(p.clienteId)),
                cuota: sol(E.cuotaSaldo(c)),
                estado: '<span class="if-badge is-' + (late ? "bad" : "gold") + '">' + (late ? "Vencida" : "Por cobrar") + "</span>",
                act:
                  '<button type="button" class="dash-link" data-act="pago-new" data-id="' +
                  esc(p.id || "") +
                  '">Cobrar</button>',
              };
            })
          )
        : empty("No hay cobranzas de este mes ni del siguiente.")) +
      "</section>" +
      '<section class="card dash-card"><div class="dash-card-h"><h2>Últimos préstamos</h2><a href="#/prestamos">Ver todos</a></div>' +
      (ult.length
        ? table(
            [
              { key: "fecha", label: "Fecha" },
              { key: "cli", label: "Cliente", html: true },
              { key: "monto", label: "Monto" },
              { key: "plazo", label: "Plazo" },
              { key: "estado", label: "Estado", html: true },
            ],
            ult.map(function (p) {
      return {
                fecha: fmtDate(p.fechaDesembolso),
                cli: dashWho(clienteOf(p.clienteId)),
                monto: sol(p.capital),
                plazo: (p.nCuotas || 0) + " " + (freq[p.frecuencia] || p.frecuencia || ""),
                estado:
                  p.estado === "cancelado"
                    ? '<span class="if-badge is-navy">Pagado</span>'
                    : p.estado === "vencido"
                    ? '<span class="if-badge is-bad">Atrasado</span>'
                    : badge(p.estado),
              };
            })
          )
        : empty("Aún no hay préstamos.")) +
      "</section></div></div>"
    );
  }

  function renderBusqueda(q) {
    var clientes = byName((db.clientes || []).filter(function (c) { return hitsQ(q, clienteSearchBlob(c)); }));
    var avales = byName((db.avales || []).filter(function (a) { return hitsQ(q, avalSearchBlob(a)); }));
    var prestamos = byDate((db.prestamos || []).filter(function (p) { return hitsQ(q, prestamoSearchBlob(p)); }), "fechaDesembolso");
    var cobranzas = byDate((db.cobranzas || []).filter(function (c) { return hitsQ(q, searchBlob(c)); }), "fecha");
    var total = clientes.length + avales.length + prestamos.length + cobranzas.length;
    return (
      pageHead("Búsqueda", "Resultados", "DNI de cliente, DNI de aval u operación en todo el sistema.") +
      (total
        ? ""
        : empty("No hay coincidencias para esa búsqueda.")) +
      (clientes.length
        ? "<h3>Clientes</h3>" +
          table(
            [
              { key: "dni", label: "DNI" },
              { key: "who", label: "Cliente" },
              { key: "act", label: "", html: true },
            ],
            clientes.slice(0, 8).map(function (c) {
    return {
                dni: c.dni,
                who: person(c),
                act: '<button type="button" class="tool-btn" data-act="cliente-hist" data-id="' + esc(c.id) + '">Historial</button>',
              };
            })
          )
        : "") +
      (avales.length
        ? "<h3>Avales</h3>" +
          table(
            [
              { key: "dni", label: "DNI" },
              { key: "who", label: "Aval" },
              { key: "cli", label: "Cliente" },
            ],
            avales.slice(0, 8).map(function (a) {
              return { dni: a.dni, who: person(a), cli: person(clienteOf(a.clienteId)) };
            })
          )
        : "") +
      (prestamos.length
        ? "<h3>Préstamos</h3>" +
          table(
            [
              { key: "codigo", label: "Operación" },
              { key: "cli", label: "Cliente" },
              { key: "saldo", label: "Saldo" },
              { key: "act", label: "", html: true },
            ],
            prestamos.slice(0, 8).map(function (p) {
              return {
                codigo: p.codigo,
                cli: person(clienteOf(p.clienteId)),
                saldo: sol(E.prestamoSaldo(db, p.id)),
                act:
                  '<div class="if-acts"><button type="button" class="tool-btn" data-act="prestamo-edit" data-id="' +
                  esc(p.id) +
                  '">Editar</button><button type="button" class="tool-btn" data-act="prestamo-ver" data-id="' +
                  esc(p.id) +
                  '">Cronograma</button></div>',
              };
            })
          )
        : "") +
      (cobranzas.length
        ? "<h3>Cobranzas</h3>" +
          table(
            [
              { key: "codigo", label: "Operación" },
              { key: "cli", label: "Cliente" },
              { key: "importe", label: "Importe" },
              { key: "act", label: "", html: true },
            ],
            cobranzas.slice(0, 8).map(function (c) {
              return {
                codigo: c.codigo,
                cli: person(clienteOf(c.clienteId)),
                importe: sol(c.importe),
                act: '<button type="button" class="tool-btn" data-act="pago-ver" data-id="' + esc(c.id) + '">Comprobante</button>',
              };
            })
          )
        : "")
    );
  }
  function renderClientes(q) {
    var list = byName(
      (db.clientes || []).filter(function (c) {
        return hitsQ(q, clienteSearchBlob(c));
      })
    );
    var rows = slice(list).map(function (c) {
      var n = db.prestamos.filter(function (p) {
        return p.clienteId === c.id;
      }).length;
      return {
        who:
          '<div class="person-name"><strong>' +
          esc(person(c)) +
          "</strong><small>DNI " +
          esc(c.dni) +
          "</small></div>",
        tel1: c.celular || "—",
        tel2: c.ref1Telefono || "—",
        correo: showMail(c.correo),
        prestamos: n,
        act:
          '<div class="if-acts"><button type="button" class="tool-btn" data-act="cliente-edit" data-id="' +
          esc(c.id) +
          '">Editar</button><button type="button" class="tool-btn" data-act="cliente-hist" data-id="' +
          esc(c.id) +
          '">Historial</button>' +
          (E.clienteSePuedeQuitar(db, c.id)
            ? '<button type="button" class="tool-btn tool-btn-bad" data-act="cliente-quitar" data-id="' +
              esc(c.id) +
              '">Quitar</button>'
            : "") +
          "</div>",
      };
    });
    return (
      pageHead("Cartera", "Clientes", "Registro, búsqueda por DNI y seguimiento de préstamos.", '<button type="button" class="tool-btn tool-btn-dark" data-act="cliente-new">Registrar cliente</button>') +
      '<section class="card verify">' +
      table(
        [
          { key: "who", label: "Cliente", html: true },
          { key: "tel1", label: "Teléfono 1" },
          { key: "tel2", label: "Teléfono 2" },
          { key: "correo", label: "Correo" },
          { key: "prestamos", label: "Préstamos" },
          { key: "act", label: "", html: true },
        ],
        rows
      ) +
      pager(list.length, ui.page) +
      "</section>"
    );
  }
  function renderAvales(q) {
    var list = byName(
      (db.avales || []).filter(function (a) {
        return hitsQ(q, avalSearchBlob(a));
      })
    );
    var rows = slice(list).map(function (a) {
    return {
        who:
          '<div class="person-name"><strong>' +
          esc(person(a)) +
          "</strong><small>DNI " +
          esc(a.dni) +
          "</small></div>",
        cli: person(clienteOf(a.clienteId)),
        celular: a.celular || "—",
        act:
          '<div class="if-acts"><button type="button" class="tool-btn" data-act="aval-edit" data-id="' +
          esc(a.id) +
          '">Editar</button>' +
          (E.avalSePuedeQuitar(db, a.id)
            ? '<button type="button" class="tool-btn tool-btn-bad" data-act="aval-quitar" data-id="' +
              esc(a.id) +
              '">Quitar</button>'
            : "") +
          "</div>",
      };
    });
    return (
      pageHead("Cartera", "Avales y garantes", "Un aval puede respaldar distintos préstamos y conserva su historial.", '<button type="button" class="tool-btn tool-btn-dark" data-act="aval-new">Registrar aval</button>') +
      '<section class="card verify">' +
      table(
        [
          { key: "who", label: "Aval", html: true },
          { key: "cli", label: "Cliente" },
          { key: "celular", label: "Celular" },
          { key: "act", label: "", html: true },
        ],
        rows
      ) +
      pager(list.length, ui.page) +
      "</section>"
    );
  }
  function renderPrestamos(q) {
    var list = byDate(
      (db.prestamos || []).filter(function (p) {
        return hitsQ(q, prestamoSearchBlob(p));
      }),
      "fechaDesembolso"
    );
    var rows = slice(list).map(function (p) {
      return {
        codigo: p.codigo,
        cli: person(clienteOf(p.clienteId)),
        capital: sol(p.capital),
        cuota: sol(p.valorCuota),
        n: p.nCuotas,
        estado: badge(p.estado),
        saldo: sol(E.prestamoSaldo(db, p.id)),
        act:
          '<div class="if-acts"><button type="button" class="tool-btn" data-act="prestamo-edit" data-id="' +
          esc(p.id) +
          '">Editar</button><button type="button" class="tool-btn" data-act="prestamo-ver" data-id="' +
          esc(p.id) +
          '">Cronograma</button></div>',
      };
    });
    return (
      pageHead("Operación", "Préstamos", "Todos los préstamos tienen Editar. Sin cobranzas puede cambiar condiciones; con cobranzas solo cliente y aval.", '<button type="button" class="tool-btn tool-btn-dark" data-act="prestamo-new">Registrar préstamo</button>') +
      '<section class="card verify">' +
      table(
        [
          { key: "codigo", label: "Código" },
          { key: "cli", label: "Cliente" },
          { key: "capital", label: "Capital" },
          { key: "cuota", label: "Cuota" },
          { key: "n", label: "Plazo" },
          { key: "saldo", label: "Saldo" },
          { key: "estado", label: "Estado", html: true },
          { key: "act", label: "", html: true },
        ],
        rows
      ) +
      pager(list.length, ui.page) +
      "</section>"
    );
  }
  function renderCobranzas(q) {
    var list = byDate(
      (db.cobranzas || []).filter(function (c) {
        if (c.anulado && !q) return false;
        return hitsQ(q, searchBlob(c));
      }),
      "fecha"
    );
    var rows = slice(list).map(function (c) {
      return {
        codigo: c.codigo,
        cli: person(clienteOf(c.clienteId)),
        fecha: fmtDate(c.fecha),
        importe: sol(c.importe),
        mora: sol(c.mora || 0),
        cap: sol(c.capitalAmortizado),
        int: sol(c.interesCobrado),
        saldo: sol(c.saldoPendiente),
        user: c.usuario || "—",
        act:
          '<div class="if-acts"><button type="button" class="tool-btn" data-act="pago-ver" data-id="' +
          esc(c.id) +
          '">Comprobante</button>' +
          (c.anulado
            ? ""
            : '<button type="button" class="tool-btn tool-btn-bad" data-act="pago-anular" data-id="' +
              esc(c.id) +
              '">Anular</button>') +
          "</div>",
      };
    });
    return (
      pageHead("Operación", "Cobranzas y pagos", "Si el cobro es después del vencimiento a las 5 p.m., se suma mora S/ 5.", '<button type="button" class="tool-btn tool-btn-dark" data-act="pago-new">Registrar pago</button>') +
      '<section class="card verify">' +
      table(
        [
          { key: "codigo", label: "Operación" },
          { key: "cli", label: "Cliente" },
          { key: "fecha", label: "Fecha" },
          { key: "importe", label: "Importe" },
          { key: "mora", label: "Mora" },
          { key: "cap", label: "Capital" },
          { key: "int", label: "Interés" },
          { key: "saldo", label: "Saldo" },
          { key: "user", label: "Usuario" },
          { key: "act", label: "", html: true },
        ],
        rows
      ) +
      pager(list.length, ui.page) +
      "</section>"
    );
  }
  function renderCaja() {
    var s = E.kpis(db);
    var list = db.movimientosCaja || [];
    var q = ui.q;
    var filtered = byDate(
      list.filter(function (m) {
        return hitsQ(q, searchBlob(m));
      }),
      "fecha"
    );
    var rows = slice(filtered).map(function (m) {
    return {
        fecha: fmtDate(m.fecha),
        tipo: m.tipo,
        desc: m.descripcion || "—",
        sentido: m.sentido,
        monto: (m.sentido === "egreso" ? "− " : "+ ") + sol(m.monto),
        estado: m.anulado ? badge("anulado") : badge("activo"),
        act: m.anulado || m.tipo === "cobranza" || m.tipo === "desembolso" || m.tipo === "pago_ganancia"
          ? '<span class="if-locked">Auditoría</span>'
          : '<div class="if-acts"><button type="button" class="tool-btn tool-btn-bad" data-act="caja-anular" data-id="' +
            esc(m.id) +
            '">Anular</button></div>',
      };
    });
    return (
      pageHead("Capital", "Caja y capital", "El dinero propio, el de inversionistas y las utilidades se muestran por separado.") +
      '<div class="grid3">' +
      '<article class="card mini"><span>Saldo actual</span><b>' +
      esc(sol(s.caja)) +
      "</b></article>" +
      '<article class="card mini if-mini-in"><span>Ingresos</span><b>' +
      esc(sol(s.ingresos)) +
      "</b></article>" +
      '<article class="card mini if-mini-out"><span>Egresos</span><b>' +
      esc(sol(s.egresos)) +
      "</b></article></div>" +
      '<div class="grid3">' +
      '<article class="card mini"><span>Mora</span><b>' +
      esc(sol(s.capitalPropio)) +
      "</b></article>" +
      '<article class="card mini"><span>Capital inversionistas</span><b>' +
      esc(sol(s.capitalInversionistas)) +
      "</b></article>" +
      '<article class="card mini"><span>Capital colocado</span><b>' +
      esc(sol(s.capitalPrestado)) +
      "</b></article></div>" +
      '<div class="if-head-actions"><button type="button" class="tool-btn tool-btn-dark" data-act="caja-in">Ingreso / aporte</button><button type="button" class="tool-btn" data-act="caja-out">Gasto / egreso</button></div>' +
      '<section class="card verify">' +
      table(
        [
          { key: "fecha", label: "Fecha" },
          { key: "tipo", label: "Tipo" },
          { key: "desc", label: "Detalle" },
          { key: "sentido", label: "Sentido" },
          { key: "monto", label: "Monto" },
          { key: "estado", label: "Estado", html: true },
          { key: "act", label: "", html: true },
        ],
        rows
      ) +
      pager(filtered.length, ui.page) +
      "</section>"
    );
  }
  function renderInversionistas(q) {
    var list = byName(
      (db.inversionistas || []).filter(function (i) {
        return hitsQ(q, invSearchBlob(i));
      })
    );
    var rows = slice(list).map(function (i) {
      return {
        who:
          '<div class="person-name"><strong>' +
          esc(person(i)) +
          "</strong><small>DNI " +
          esc(i.dni) +
          "</small></div>",
        cap: sol(E.inversionistaCapital(db, i.id)),
        acuerdo: i.montoAcordado > 0 ? sol(i.montoAcordado) : (i.porcentaje ? Number(i.porcentaje).toLocaleString("es-PE") + " %" : "—"),
        estado: badge(i.estado),
        act:
          '<div class="if-acts"><button type="button" class="tool-btn" data-act="inv-ver" data-id="' +
          esc(i.id) +
          '">Estado</button><button type="button" class="tool-btn" data-act="inv-edit" data-id="' +
          esc(i.id) +
          '">Editar</button>' +
          (E.inversionistaSePuedeQuitar(db, i.id)
            ? '<button type="button" class="tool-btn tool-btn-bad" data-act="inv-quitar" data-id="' +
              esc(i.id) +
              '">Quitar</button>'
            : "") +
          "</div>",
      };
    });
    return (
      pageHead("Capital", "Inversionistas", "El capital aportado no se confunde con las ganancias. Las rentabilidades se calculan según el acuerdo y no se presentan como garantizadas.", '<button type="button" class="tool-btn tool-btn-dark" data-act="inv-new">Registrar inversionista</button>') +
      '<p class="if-legal">' +
      esc(E.cfgOf(db).avisoLegal) +
      "</p>" +
      '<section class="card verify">' +
      table(
        [
          { key: "who", label: "Inversionista", html: true },
          { key: "cap", label: "Capital vigente" },
          { key: "acuerdo", label: "Acuerdo" },
          { key: "estado", label: "Estado", html: true },
          { key: "act", label: "", html: true },
        ],
        rows
      ) +
      pager(list.length, ui.page) +
      "</section>"
    );
  }
  function renderRankingMora(q) {
    var res = E.dispatch("reporte", db, { tipo: "ranking_mora", from: "", to: "" });
    var list = ((res.data && res.data.rows) || []).filter(function (r) {
      return hitsQ(q, searchBlob(r));
    });
    var rows = slice(list).map(function (r) {
      return {
        puesto: r.puesto,
        dni: r.dni || "—",
        cli: r.cliente || person({ nombres: r.nombres, apellidos: r.apellidos }),
        cel: r.celular || "—",
        veces: r.veces,
        mora: sol(r.moraTotal),
        ultima: fmtDate(r.ultimaFecha),
        activos: r.prestamosActivos,
        saldo: sol(r.saldoPendiente),
      };
    });
    return (
      pageHead(
        "Análisis",
        "Ranking de mora",
        "Personas con mora de mayor a menor. Sirve para decidir a quién no prestar tanto."
      ) +
      '<section class="card verify">' +
      table(
        [
          { key: "puesto", label: "#" },
          { key: "dni", label: "DNI" },
          { key: "cli", label: "Cliente" },
          { key: "cel", label: "Celular" },
          { key: "veces", label: "Veces mora" },
          { key: "mora", label: "Mora total" },
          { key: "ultima", label: "Última mora" },
          { key: "activos", label: "Prést. activos" },
          { key: "saldo", label: "Saldo" },
        ],
        rows
      ) +
      pager(list.length, ui.page) +
      "</section>"
    );
  }
  function renderReportes() {
    var tipo = ui.report || "cobranzas";
    var from = ui.from || "";
    var to = ui.to || "";
    var res = E.dispatch("reporte", db, { tipo: tipo, from: from, to: to });
    var rows = (res.data && res.data.rows) || [];
    if (ui.q) {
      rows = rows.filter(function (r) {
        return hitsQ(ui.q, searchBlob(r));
      });
    }
    var colsMap = {
      clientes: [
        { key: "dni", label: "DNI" },
        { key: "apellidos", label: "Apellidos" },
        { key: "nombres", label: "Nombres" },
        { key: "celular", label: "Teléfono 1" },
        { key: "ref1Telefono", label: "Teléfono 2" },
        { key: "correo", label: "Correo" },
      ],
      prestamos: [
        { key: "codigo", label: "Código" },
        { key: "capital", label: "Capital" },
        { key: "tasa", label: "Tasa" },
        { key: "fechaDesembolso", label: "Desembolso" },
        { key: "estado", label: "Estado" },
      ],
      prestamos_otorgados: [
        { key: "codigo", label: "Código" },
        { key: "capital", label: "Capital" },
        { key: "fechaDesembolso", label: "Desembolso" },
        { key: "estado", label: "Estado" },
      ],
      prestamos_cancelados: [
        { key: "codigo", label: "Código" },
        { key: "capital", label: "Capital" },
        { key: "estado", label: "Estado" },
      ],
      prestamos_pendientes: [
        { key: "codigo", label: "Código" },
        { key: "capital", label: "Capital" },
        { key: "estado", label: "Estado" },
      ],
      cobranzas: [
        { key: "codigo", label: "Operación" },
        { key: "fecha", label: "Fecha" },
        { key: "importe", label: "Importe" },
        { key: "capitalAmortizado", label: "Capital" },
        { key: "interesCobrado", label: "Interés" },
      ],
      ranking_mora: [
        { key: "puesto", label: "#" },
        { key: "dni", label: "DNI" },
        { key: "cliente", label: "Cliente" },
        { key: "celular", label: "Celular" },
        { key: "veces", label: "Veces mora" },
        { key: "moraTotal", label: "Mora total" },
        { key: "ultimaFecha", label: "Última mora" },
        { key: "prestamosActivos", label: "Prést. activos" },
        { key: "saldoPendiente", label: "Saldo" },
      ],
      cuotas_vencidas: [
        { key: "nro", label: "Cuota" },
        { key: "fechaVencimiento", label: "Vencimiento" },
        { key: "monto", label: "Monto" },
        { key: "pagado", label: "Pagado" },
      ],
      intereses: [
        { key: "codigo", label: "Operación" },
        { key: "fecha", label: "Fecha" },
        { key: "interesCobrado", label: "Interés cobrado" },
      ],
      gastos: [
        { key: "fecha", label: "Fecha" },
        { key: "descripcion", label: "Detalle" },
        { key: "monto", label: "Monto" },
      ],
      caja: [
        { key: "fecha", label: "Fecha" },
        { key: "tipo", label: "Tipo" },
        { key: "sentido", label: "Sentido" },
        { key: "monto", label: "Monto" },
      ],
      capital: [
        { key: "fecha", label: "Fecha" },
        { key: "tipo", label: "Tipo" },
        { key: "sentido", label: "Sentido" },
        { key: "monto", label: "Monto" },
      ],
      inversionistas: [
        { key: "dni", label: "DNI" },
        { key: "apellidos", label: "Apellidos" },
        { key: "nombres", label: "Nombres" },
        { key: "estado", label: "Estado" },
      ],
      ganancias: [
        { key: "fecha", label: "Fecha" },
        { key: "monto", label: "Monto" },
        { key: "estado", label: "Estado" },
      ],
    };
    var cols = colsMap[tipo] || colsMap.cobranzas;
    var moneyKeys = {
      capital: 1,
      importe: 1,
      capitalAmortizado: 1,
      interesCobrado: 1,
      monto: 1,
      pagado: 1,
      moraTotal: 1,
      saldoPendiente: 1,
      importePagado: 1,
    };
    var view = slice(rows).map(function (r) {
      var o = {};
      cols.forEach(function (c) {
        var v = r[c.key];
        if (c.key === "tasa" && v != null && v !== "") o[c.key] = Number(v).toLocaleString("es-PE") + " %";
        else if (moneyKeys[c.key] && v != null && v !== "") o[c.key] = sol(v);
        else if (c.key === "fecha" || c.key === "fechaDesembolso" || c.key === "fechaVencimiento" || c.key === "ultimaFecha") o[c.key] = fmtDate(v);
        else if (c.key === "correo") o[c.key] = showMail(v);
        else o[c.key] = v == null ? "" : v;
      });
      return o;
    });
    var opts = [
      ["clientes", "Clientes registrados"],
      ["prestamos_otorgados", "Préstamos otorgados"],
      ["prestamos_cancelados", "Préstamos cancelados"],
      ["prestamos_pendientes", "Préstamos pendientes"],
      ["cobranzas", "Cobranzas realizadas"],
      ["ranking_mora", "Ranking de mora"],
      ["cuotas_vencidas", "Cuotas vencidas"],
      ["intereses", "Intereses cobrados"],
      ["gastos", "Gastos"],
      ["ganancias", "Ganancias / liquidaciones"],
      ["capital", "Capital y caja"],
      ["inversionistas", "Estado de inversionistas"],
    ];
    return (
      pageHead(
        "Análisis",
        "Reportes",
        tipo === "ranking_mora"
          ? "Personas con mora ordenadas de mayor a menor. Sirve para decidir a quién no prestar tanto."
          : "Filtros por fecha, exportación a Excel y PDF."
      ) +
      '<section class="card verify"><div class="verify-head"><div><h2>Consulta</h2><p class="if-count">' +
      rows.length +
      " registros</p></div><div class=\"verify-tools\">" +
      '<select id="rep-tipo" class="if-select">' +
      opts
        .map(function (o) {
          return '<option value="' + o[0] + '"' + (tipo === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
        })
        .join("") +
      "</select>" +
      '<input id="rep-from" class="if-date" type="date" value="' +
      esc(from) +
      '" />' +
      '<input id="rep-to" class="if-date" type="date" value="' +
      esc(to) +
      '" />' +
      '<button type="button" class="tool-btn" data-act="rep-run">Filtrar</button>' +
      '<span class="export-btns"><button type="button" class="tool-btn export-btn" data-act="export-xlsx">Excel</button><button type="button" class="tool-btn tool-btn-dark export-btn" data-act="export-pdf">PDF</button></span></div></div>' +
      table(cols, view) +
      pager(rows.length, ui.page) +
      "</section>"
    );
  }
  function render(route, q) {
    ui.q = foldQ(q);
    if (route === "/clientes") return renderClientes(ui.q);
    if (route === "/avales") return renderAvales(ui.q);
    if (route === "/prestamos") return renderPrestamos(ui.q);
    if (route === "/cobranzas") return renderCobranzas(ui.q);
    if (route === "/caja") return renderCaja();
    if (route === "/inversionistas") return renderInversionistas(ui.q);
    if (route === "/reportes") return renderReportes();
    if (route === "/ranking-mora") return renderRankingMora(ui.q);
    return renderDashboard();
  }
  function tasaForm() {
    var cfg = E.cfgOf(db);
    var n = cfg.tasaDefault != null ? cfg.tasaDefault : 10;
    openModal(
      "Interés",
      "Tasa predeterminada",
      '<form id="tasa-form" class="if-form"><div class="form-grid">' +
        field("tasaDefault", "Porcentaje %", "number", n, { required: true, step: "0.01", min: 0 }) +
        "</div>" +
        modalActions("Guardar") +
        "</form>"
    );
  }
  function paintRate() {
    var el = $("rate-btn");
    if (!el || !db || !E) return;
    var n = E.cfgOf(db).tasaDefault;
    if (n == null || !isFinite(Number(n))) n = 10;
    var txt = Number(n).toLocaleString("es-PE", { maximumFractionDigits: 2 }) + "%";
    el.setAttribute("aria-label", "Tasa de interés " + txt);
    el.title = "Interés " + txt;
  }
  function foldQ(q) {
    return String(q || "")
      .toLowerCase()
      .trim();
  }

  function paint() {
    if (!db) return;
    var nav = $("nav");
    var app = $("app");
    var search = $("q");
    if (!nav || !app) return;
    var current = parseRoute(location.hash);
    if (current === "/configuracion") {
      location.hash = "#/dashboard";
      current = "/dashboard";
    }
    nav.innerHTML = navHtml(current);
    app.innerHTML = render(current, search ? search.value : "");
    paintNotices();
    paintMoveBadge();
    paintUser();
    paintRate();
  }
  function paintUser() {
    var name = (session && session.nombre) || "Administrador";
    ["hello-name", "hello-menu-name"].forEach(function (id) {
      if ($(id)) $(id).textContent = name;
    });
  }
  function paintNotices() {
    var list = cobrosCerca();
    var hoy = today();
    var badgeEl = $("notice-badge");
    var sub = $("notice-sub");
    var box = $("notice-list");
    var enable = $("notice-enable");
    if (!badgeEl || !box) return;
    badgeEl.hidden = !list.length;
    badgeEl.textContent = list.length > 99 ? "99+" : String(list.length);
    if (sub) {
      sub.textContent = list.length
        ? list.length + " cobro" + (list.length === 1 ? "" : "s") + " vencido" + (list.length === 1 ? "" : "s") + " o por vencer"
        : "Sin cobros cercanos";
    }
    if (enable) enable.hidden = !root.Notification || notifyPerm() === "granted";
    box.innerHTML = list.length
      ? list
          .slice(0, 12)
          .map(function (c) {
            var p = E.find(db.prestamos, c.prestamoId) || {};
            var late = String(c.fechaVencimiento || "") < hoy;
        return (
              '<button type="button" class="notice-item ' +
              (late ? "is-late" : "is-soon") +
              '" data-act="pago-new" data-id="' +
              esc(p.id || "") +
          '"><span class="avatar">' +
              esc(initials(clienteOf(p.clienteId))) +
              "</span><div><strong>Cuota " +
              esc(c.nro) +
              " · " +
              esc(etiquetaCobro(c)) +
          "</strong><small>" +
              esc(person(clienteOf(p.clienteId))) +
              "</small><small>" +
              esc(p.codigo || "") +
              " · " +
              esc(sol(E.cuotaSaldo(c))) +
              "</small></div><div class=\"notice-time\">" +
              esc(fmtDate(c.fechaVencimiento)) +
              "</div></button>"
            );
          })
          .join("")
      : '<p class="notice-empty">No hay cobros cercanos ni vencidos.</p>';
    alertDesktopCobros();
  }
  function paintMoveBadge() {
    var n = (db && db.auditoria ? db.auditoria.length : 0) || 0;
    var badgeEl = $("moves-badge");
    if (!badgeEl) return;
    badgeEl.hidden = !n;
    badgeEl.textContent = n > 99 ? "99+" : String(n);
  }
  function nombreDesdeAuditoria(m) {
    if (!m) return "";
    var det = String(m.detalle || "");
    if (m.entidad === "clientes") {
      var cli = E.find(db.clientes, m.entidadId);
      return cli ? person(cli) : det;
    }
    if (m.entidad === "prestamos" || m.entidad === "prestamo") {
      var pre = E.find(db.prestamos, m.entidadId);
      if (pre) return person(clienteOf(pre.clienteId));
    }
    if (m.entidad === "cobranzas") {
      var cob = E.find(db.cobranzas, m.entidadId);
      if (cob) return person(clienteOf(cob.clienteId));
    }
    if (m.entidad === "avales") {
      var av = E.find(db.avales, m.entidadId);
      if (av) return person(clienteOf(av.clienteId));
    }
    return "";
  }
  function paintMoves() {
    var list = (db.auditoria || []).slice();
    var pages = Math.max(1, Math.ceil(list.length / PAGE));
    if (movesPage > pages) movesPage = pages;
    var sliceRows = list.slice((movesPage - 1) * PAGE, movesPage * PAGE);
    $("moves-count").textContent = list.length ? list.length + " operaciones auditadas" : "Sin operaciones";
    $("moves-list").innerHTML = sliceRows.length
      ? sliceRows
          .map(function (m) {
            var nombre = nombreDesdeAuditoria(m);
    return (
              '<article class="move-row"><time>' +
              esc(fmtDate(m.fecha)) +
              "</time><p>" +
              (nombre ? "<strong>" + esc(nombre) + "</strong> · " : "") +
              esc((m.accion || "") + " · " + (m.entidad || "") + " · " + (m.detalle || "")) +
              "</p></article>"
            );
          })
          .join("")
      : '<p class="moves-empty">Las altas, pagos y anulaciones quedan registradas aquí.</p>';
    var pagerEl = $("moves-pager");
    if (list.length <= PAGE) {
      pagerEl.hidden = true;
      return;
    }
    pagerEl.hidden = false;
    pagerEl.innerHTML =
      '<button type="button" class="page-btn" data-moves-page="' +
      (movesPage - 1) +
      '"' +
      (movesPage <= 1 ? " disabled" : "") +
      ">Anterior</button><span>" +
      movesPage +
      " / " +
      pages +
      '</span><button type="button" class="page-btn" data-moves-page="' +
      (movesPage + 1) +
      '"' +
      (movesPage >= pages ? " disabled" : "") +
      ">Siguiente</button>";
  }

  function clientesOpts(sel) {
    return (db.clientes || [])
      .filter(function (c) {
        return c.estado !== "inactivo";
      })
          .map(function (c) {
        return { id: c.id, label: person(c) + " · " + c.dni };
      })
      .concat(sel ? [] : []);
  }
  function avalesOpts(clienteId) {
    return [{ id: "", label: "Sin aval" }].concat(
      (db.avales || [])
        .filter(function (a) {
          return !clienteId || a.clienteId === clienteId;
        })
        .map(function (a) {
          return { id: a.id, label: person(a) + " · " + a.dni };
        })
    );
  }

  function clienteForm(row) {
    row = row || {};
    openModal(row.id ? "Editar cliente" : "Registrar cliente", "Datos personales", 
      '<form id="ent-form" class="if-form" data-kind="cliente" data-id="' +
        esc(row.id || "") +
        '"><div class="form-grid form-grid-3">' +
        field("dni", "DNI", "text", row.dni, { required: true, maxlength: 8, placeholder: "8 dígitos" }) +
        field("nombres", "Nombres", "text", row.nombres, { required: true }) +
        field("apellidos", "Apellidos", "text", row.apellidos, { required: true }) +
        field("celular", "Teléfono 1", "tel", row.celular) +
        field("ref1Telefono", "Teléfono 2", "tel", row.ref1Telefono) +
        field("correo", "Correo electrónico", "email", row.correo, { required: true, placeholder: "nombre@correo.com" }) +
        field("direccion", "Dirección", "text", row.direccion) +
        '<input type="hidden" name="estado" value="' +
        esc(row.estado || "activo") +
        '" />' +
        "</div>" +
        modalActions(row.id ? "Guardar cambios" : "Registrar cliente") +
        "</form>"
    );
  }
  function avalForm(row) {
    row = row || {};
    openModal(row.id ? "Editar aval" : "Registrar aval", "Garante",
      '<form id="ent-form" class="if-form" data-kind="aval" data-id="' +
        esc(row.id || "") +
        '"><div class="form-grid form-grid-3">' +
        field("clienteId", "Cliente", "select", row.clienteId, { required: true, options: clientesOpts() }) +
        field("dni", "DNI del aval", "text", row.dni, { required: true, maxlength: 8 }) +
        field("nombres", "Nombres", "text", row.nombres, { required: true }) +
        field("apellidos", "Apellidos", "text", row.apellidos, { required: true }) +
        field("celular", "Celular", "tel", row.celular) +
        field("direccion", "Dirección", "text", row.direccion) +
        field("parentesco", "Parentesco", "text", row.parentesco, { placeholder: "Hermano, cónyuge, padre" }) +
        '<input type="hidden" name="estado" value="' +
        esc(row.estado || "activo") +
        '" />' +
        "</div>" +
        modalActions(row.id ? "Guardar cambios" : "Registrar aval") +
        "</form>"
    );
  }
  function scheduleHtml(plan) {
    if (!plan || !plan.cuotas) return "";
    return (
      '<div class="if-plan"><div class="if-plan-kpis"><div><span>Intereses</span><b>' +
      esc(sol(plan.totalIntereses)) +
      "</b></div><div><span>Total a devolver</span><b>" +
      esc(sol(plan.totalDevolver)) +
      "</b></div><div><span>Cuota</span><b>" +
      esc(sol(plan.valorCuota)) +
      "</b></div></div>" +
      table(
        [
          { key: "nro", label: "N°" },
          { key: "fechaVencimiento", label: "Vence" },
          { key: "capital", label: "Capital" },
          { key: "interes", label: "Interés" },
          { key: "monto", label: "Cuota" },
        ],
        plan.cuotas.map(function (c) {
          return {
            nro: c.nro,
            fechaVencimiento: fmtDate(c.fechaVencimiento),
            capital: sol(c.capital),
            interes: sol(c.interes),
            monto: sol(c.monto),
          };
        })
      ) +
      "</div>"
    );
  }
  function prestamoForm(row) {
    row = row || {};
    var cfg = E.cfgOf(db);
    var editando = !!row.id;
    var conPagos =
      editando &&
      ((db.cobranzas || []).some(function (c) {
        return !c.anulado && String(c.prestamoId) === String(row.id);
      }) ||
        row.estado === "cancelado" ||
        row.estado === "refinanciado");
    var lock = !!conPagos;
    openModal(editando ? "Editar préstamo" : "Registrar préstamo", editando ? (row.codigo || "Condiciones") : "Condiciones y cronograma",
      '<form id="loan-form" class="if-form" data-kind="prestamo" data-id="' +
        esc(row.id || "") +
        '">' +
        (editando
          ? lock
            ? '<p class="if-legal">Este préstamo ya tiene cobranzas o está cerrado. Puede cambiar cliente y aval. El capital, tasa y cuotas quedan fijos.</p>'
            : '<p class="if-legal">Al guardar se recalcula el cronograma y se actualiza el desembolso en caja.</p>'
          : "") +
        '<div class="form-grid form-grid-3">' +
        field("clienteId", "Cliente", "select", row.clienteId, { required: true, options: clientesOpts() }) +
        field("avalId", "Aval", "select", row.avalId || "", { options: avalesOpts(row.clienteId) }) +
        field("capital", "Capital S/", "number", row.capital || "", { required: true, step: "0.01", min: 1, readonly: lock }) +
        field("tasa", "Tasa %", "number", row.tasa != null ? row.tasa : cfg.tasaDefault, { required: true, step: "0.01", readonly: lock }) +
        '<input type="hidden" name="tipoTasa" value="' +
        esc(row.tipoTasa || cfg.tipoTasaDefault || "plana") +
        '" />' +
        field("frecuencia", "Frecuencia", "select", row.frecuencia || cfg.frecuenciaDefault, {
          options: [
            { id: "diaria", label: "Diaria" },
            { id: "semanal", label: "Semanal" },
            { id: "quincenal", label: "Quincenal" },
            { id: "mensual", label: "Mensual" },
          ],
          disabled: lock,
        }) +
        field("nCuotas", "N° de cuotas", "number", row.nCuotas || cfg.nCuotasDefault, { required: true, min: 1, readonly: lock }) +
        field("fechaDesembolso", "Fecha de desembolso", "date", row.fechaDesembolso || today(), { required: true, readonly: lock }) +
        field("fechaPrimeraCuota", "Primera cuota", "date", row.fechaPrimeraCuota || today(), { required: true, readonly: lock }) +
        '</div><div id="loan-preview" class="if-preview"></div>' +
        modalActions(editando ? "Guardar cambios" : "Confirmar desembolso") +
        "</form>"
    );
    refreshLoanPreview();
  }
  function refreshLoanPreview() {
    var form = $("loan-form");
    var box = $("loan-preview");
    if (!form || !box) return;
    var data = formVal(form);
    var res = E.calcSchedule(data);
    box.innerHTML = res.ok ? scheduleHtml(res.data) : '<p class="if-warn">' + esc(res.message) + "</p>";
  }
  function pagoForm(prestamoId) {
    var activos = (db.prestamos || []).filter(function (p) {
      return p.estado === "activo" || p.estado === "vencido";
    });
    var selected = prestamoId && E.find(activos, prestamoId) ? prestamoId : activos[0] ? activos[0].id : "";
    openModal("Registrar pago", "Cobranzas",
      '<form id="pay-form" class="if-form" data-kind="pago"><div class="form-grid form-grid-3">' +
        field(
          "prestamoId",
          "Préstamo",
          "select",
          selected,
          {
            required: true,
            options: activos.map(function (p) {
              return { id: p.id, label: p.codigo + " · " + person(clienteOf(p.clienteId)) + " · saldo " + sol(E.prestamoSaldo(db, p.id)) };
            }),
          }
        ) +
        field("importe", "Importe recibido S/", "number", "", { required: true, step: "0.01", min: 0.01 }) +
        field("fecha", "Fecha", "date", today(), { required: true }) +
        '</div><div id="pay-info" class="if-preview"></div>' +
        modalActions("Registrar cobranza") +
        "</form>"
    );
    refreshPayInfo();
  }
  function refreshPayInfo() {
    var form = $("pay-form");
    var box = $("pay-info");
    if (!form || !box) return;
    var data = formVal(form);
    var id = data.prestamoId;
    var p = E.find(db.prestamos, id);
    if (!p) {
      box.innerHTML = empty("No hay préstamos activos. Registre un desembolso primero.");
      return;
    }
    var cuotas = db.cuotas
      .filter(function (c) {
        return c.prestamoId === p.id;
      })
      .sort(function (a, b) {
        return a.nro - b.nro;
      });
    var pending = cuotas.filter(function (c) {
      return E.cuotaSaldo(c) > 0.009;
    })[0];
    var moraPrev = pending
      ? E.calcMoraCobro(db, data.fecha || today(), data.hora || E.limaTime(), pending.fechaVencimiento)
      : 0;
    box.innerHTML =
      "<p class=\"muted\">Saldo pendiente: <b>" +
      esc(sol(E.prestamoSaldo(db, p.id))) +
      "</b>. Puede pagar una cuota o un importe parcial.</p>" +
      (moraPrev > 0
        ? '<p class="if-warn">Cobro fuera de hora/fecha: se sumará mora <b>' +
          esc(sol(moraPrev)) +
          "</b>.</p>"
        : '<p class="muted">Sin mora si cobra hasta el vencimiento a las 5:00 p.m.</p>') +
      table(
        [
          { key: "nro", label: "Cuota" },
          { key: "fecha", label: "Vence" },
          { key: "monto", label: "Monto" },
          { key: "pagado", label: "Pagado" },
          { key: "saldo", label: "Saldo" },
          { key: "est", label: "Estado", html: true },
        ],
        cuotas.map(function (c) {
          var st = c.estado;
          if (E.cuotaSaldo(c) > 0.009 && c.fechaVencimiento < today()) st = "vencido";
      return {
            nro: c.nro,
            fecha: fmtDate(c.fechaVencimiento),
            monto: sol(c.monto),
            pagado: sol(c.pagado || 0),
            saldo: sol(E.cuotaSaldo(c)),
            est: badge(st),
          };
        })
      );
  }
  function cajaForm(sentido) {
    var tiposIn = [
      { id: "aporte_propio", label: "Aporte de capital propio" },
      { id: "otro_ingreso", label: "Otro ingreso" },
    ];
    var tiposOut = [
      { id: "gasto", label: "Gasto administrativo" },
      { id: "devolucion_propio", label: "Devolución de capital propio" },
      { id: "otro_egreso", label: "Otro egreso" },
    ];
    openModal(sentido === "ingreso" ? "Registrar ingreso" : "Registrar egreso", "Caja",
      '<form id="ent-form" class="if-form" data-kind="caja"><div class="form-grid form-grid-3">' +
        field("tipo", "Tipo", "select", "", { options: sentido === "ingreso" ? tiposIn : tiposOut }) +
        field("monto", "Monto S/", "number", "", { required: true, step: "0.01", min: 0.01 }) +
        field("fecha", "Fecha", "date", today(), { required: true }) +
        field("descripcion", "Descripción", "textarea", "") +
        '<input type="hidden" name="sentido" value="' +
        esc(sentido) +
        '" /></div>' +
        modalActions(sentido === "ingreso" ? "Registrar ingreso" : "Registrar egreso") +
        "</form>"
    );
  }
  function invForm(row) {
    row = row || {};
    openModal(row.id ? "Editar inversionista" : "Registrar inversionista", "Capital de terceros",
      '<form id="ent-form" class="if-form" data-kind="inv" data-id="' +
        esc(row.id || "") +
        '"><p class="if-legal">Registrar inversionistas no equivale a autorización para captar dinero del público.</p><div class="form-grid form-grid-3">' +
        field("dni", "DNI", "text", row.dni, { required: true, maxlength: 8 }) +
        field("nombres", "Nombres", "text", row.nombres, { required: true }) +
        field("apellidos", "Apellidos", "text", row.apellidos, { required: true }) +
        field("celular", "Celular", "tel", row.celular) +
        field("direccion", "Dirección", "text", row.direccion) +
        (row.id ? "" : field("montoAportado", "Monto del primer aporte S/", "number", "", { step: "0.01" })) +
        (row.id ? "" : field("fechaAporte", "Fecha del aporte", "date", today())) +
        field("porcentaje", "% acordado", "number", row.porcentaje || "", { step: "0.01" }) +
        field("montoAcordado", "Monto fijo por periodo S/", "number", row.montoAcordado || "", { step: "0.01" }) +
        '<input type="hidden" name="fechaIncorporacion" value="' +
        esc(row.fechaIncorporacion || today()) +
        '" />' +
        '<input type="hidden" name="fechaVencimiento" value="' +
        esc(row.fechaVencimiento || "") +
        '" />' +
        '<input type="hidden" name="modalidad" value="' +
        esc(row.modalidad || "fija") +
        '" />' +
        '<input type="hidden" name="frecuenciaLiquidacion" value="' +
        esc(row.frecuenciaLiquidacion || "mensual") +
        '" />' +
        '<input type="hidden" name="estado" value="' +
        esc(row.estado || "activo") +
        '" />' +
        "</div>" +
        modalActions(row.id ? "Guardar cambios" : "Registrar inversionista") +
        "</form>"
    );
  }
  function showHistorial(id) {
    var res = E.dispatch("clienteHistorial", db, { id: id });
    if (!res.ok) return swalErr(res.message);
    var h = res.data;
    var nombreCli = person(h.cliente);
    var vigentes = h.prestamosActivos || (h.prestamos || []).filter(function (p) {
      return p.estado !== "cancelado";
    });
    var cerrados = h.historial && h.historial.length
      ? h.historial
      : (h.prestamosTerminados || []).map(function (p) {
        return {
            codigo: p.codigo,
            cliente: nombreCli,
            capital: p.capital,
            totalPagado: p.totalDevolver,
            fechaCierre: p.updatedAt,
            nCuotas: p.nCuotas,
      };
    });
    openModal("Historial del cliente", nombreCli,
      '<div class="if-hist"><p class="if-hist-name"><strong>' +
        esc(nombreCli) +
        "</strong></p><p class=\"muted\">DNI " +
        esc(h.cliente.dni) +
        " · " +
        esc(h.cliente.celular || "sin celular") +
        " · " +
        esc(h.cliente.correo ? String(h.cliente.correo).toUpperCase() : "sin correo") +
        "</p>" +
        "<h3>Préstamos vigentes</h3>" +
        table(
          [
            { key: "cliente", label: "Cliente" },
            { key: "codigo", label: "Código" },
            { key: "capital", label: "Capital" },
            { key: "estado", label: "Estado", html: true },
            { key: "saldo", label: "Saldo" },
          ],
          vigentes.map(function (p) {
      return {
              cliente: nombreCli,
              codigo: p.codigo,
              capital: sol(p.capital),
              estado: badge(p.estado),
              saldo: sol(E.prestamoSaldo(db, p.id)),
            };
          })
        ) +
        "<h3>Préstamos terminados</h3>" +
        table(
          [
            { key: "cliente", label: "Cliente" },
            { key: "codigo", label: "Código" },
            { key: "capital", label: "Capital" },
            { key: "pagado", label: "Pagado" },
            { key: "cierre", label: "Cierre" },
          ],
          cerrados.map(function (p) {
            return {
              cliente: p.cliente || nombreCli,
              codigo: p.codigo,
              capital: sol(p.capital),
              pagado: sol(p.totalPagado != null ? p.totalPagado : p.totalDevolver),
              cierre: fmtStamp(p.fechaCierre || p.updatedAt || p.createdAt),
            };
          })
        ) +
        "<h3>Avales</h3>" +
        (h.avales.length
          ? "<ul class=\"if-list\">" +
            h.avales
              .map(function (a) {
                return "<li>" + esc(person(a)) + " · DNI " + esc(a.dni) + "</li>";
              })
              .join("") +
            "</ul>"
          : empty("Sin avales.")) +
        "</div>" +
        modalCloseBar()
    );
  }
  function showCronograma(id) {
    var p = E.find(db.prestamos, id);
    if (!p) return;
    var cuotas = db.cuotas
      .filter(function (c) {
        return c.prestamoId === p.id;
      })
      .sort(function (a, b) {
        return a.nro - b.nro;
      });
    openModal(p.codigo, person(clienteOf(p.clienteId)),
      "<p class=\"muted\">" +
        esc(sol(p.capital)) +
        " · tasa " +
        esc(p.tasa) +
        "% · " +
        esc(p.frecuencia) +
        "</p>" +
        table(
          [
            { key: "nro", label: "N°" },
            { key: "fecha", label: "Vence" },
            { key: "monto", label: "Cuota" },
            { key: "pagado", label: "Pagado" },
            { key: "saldo", label: "Saldo" },
            { key: "est", label: "Estado", html: true },
          ],
          cuotas.map(function (c) {
            return {
              nro: c.nro,
              fecha: fmtDate(c.fechaVencimiento),
              monto: sol(c.monto),
              pagado: sol(c.pagado || 0),
              saldo: sol(E.cuotaSaldo(c)),
              est: badge(c.estado),
            };
          })
        ) +
        modalCloseBar()
    );
  }
  function showComprobante(id) {
    var c = E.find(db.cobranzas, id);
    if (!c) return;
    var p = E.find(db.prestamos, c.prestamoId) || {};
    var cli = clienteOf(c.clienteId);
    var cuota = E.find(db.cuotas, c.cuotaId);
    var nroCuota = cuota && cuota.nro ? String(cuota.nro) : "—";
    var mora = Number(c.mora || 0);
    var total = E.money(Number(c.totalCobrado != null ? c.totalCobrado : Number(c.importe || 0) + mora));
    openModal("Comprobante de pago", c.codigo,
      '<div class="if-recibo"><img src="JL.jpeg" alt="Impulsa Financiera" /><p><strong>' +
        esc(person(cli)) +
        "</strong></p>" +
        (cli.correo ? "<p>" + esc(showMail(cli.correo)) + "</p>" : "") +
        "<p>Préstamo " +
        esc(p.codigo || "") +
        '</p><div class="if-plan-kpis if-recibo-kpis"><div><span>Número de cuota</span><b>' +
        esc(nroCuota) +
        "</b></div><div><span>Pago de cuota</span><b>" +
        esc(sol(c.importe)) +
        "</b></div><div><span>Mora</span><b>" +
        esc(sol(mora)) +
        "</b></div><div><span>Total cobrado</span><b>" +
        esc(sol(total)) +
        "</b></div></div><p class=\"if-letras\">Son: " +
        esc(numeroEnLetras(total)) +
                "</p><p class=\"muted\">" +
        esc(fmtDate(c.fecha)) +
        (c.hora ? " · " + esc(c.hora) : "") +
        " · " +
        esc(c.usuario || "") +
                "</p>" +
        modalCloseBar('<button type="button" class="tool-btn tool-btn-ghost" data-act="recibo-print">Imprimir / PDF</button>') +
        "</div>"
    );
  }
  function showInv(id) {
    var res = E.dispatch("inversionistaEstado", db, { id: id });
    if (!res.ok) return swalErr(res.message);
    var d = res.data;
    openModal("Estado de cuenta", person(d.inversionista),
      '<div class="if-hist"><div class="if-plan-kpis"><div><span>Capital vigente</span><b>' +
        esc(sol(d.capitalVigente)) +
        "</b></div><div><span>Ganancias pagadas</span><b>" +
        esc(sol(d.gananciasPagadas)) +
        "</b></div><div><span>Pendiente</span><b>" +
        esc(sol(d.gananciasPendientes)) +
        "</b></div><div><span>Estimado del periodo</span><b>" +
        esc(sol(d.gananciaEstimada)) +
        "</b></div></div><p class=\"muted\">Estimado según el acuerdo. No es una rentabilidad garantizada.</p>" +
        '<div class="if-acts" style="justify-content:flex-start;margin:8px 22px 16px"><button type="button" class="tool-btn" data-act="inv-aporte" data-id="' +
        esc(id) +
        '">Aporte</button><button type="button" class="tool-btn" data-act="inv-dev" data-id="' +
        esc(id) +
        '">Devolver capital</button><button type="button" class="tool-btn tool-btn-dark" data-act="inv-liq" data-id="' +
        esc(id) +
        '">Generar liquidación</button></div>' +
        "<h3>Aportes</h3>" +
        table(
          [
            { key: "fecha", label: "Fecha" },
            { key: "tipo", label: "Tipo" },
            { key: "monto", label: "Monto" },
          ],
          d.aportes.map(function (a) {
            return { fecha: fmtDate(a.fecha), tipo: a.tipo, monto: sol(a.monto) };
          })
        ) +
        "<h3>Liquidaciones</h3>" +
        table(
          [
            { key: "fecha", label: "Fecha" },
            { key: "monto", label: "Monto" },
            { key: "estado", label: "Estado", html: true },
            { key: "act", label: "", html: true },
          ],
          d.liquidaciones.map(function (l) {
            return {
              fecha: fmtDate(l.fecha),
              monto: sol(l.monto),
              estado: badge(l.estado),
              act:
                l.estado === "pendiente"
                  ? '<button type="button" class="tool-btn" data-act="inv-pagar" data-id="' + esc(l.id) + '">Pagar</button>'
                  : "",
            };
          })
        ) +
        "</div>"
    );
  }

  function handleSubmit(form) {
    if (!form || form.getAttribute("data-busy") === "1") return;
    var kind = form.getAttribute("data-kind");
    var data = formVal(form);
    if (form.id) data.id = form.getAttribute("data-id") || "";
    var action = {
      cliente: "saveCliente",
      aval: "saveAval",
      prestamo: "savePrestamo",
      pago: "registrarPago",
      caja: "registrarMovimiento",
      inv: "saveInversionista",
    }[kind];
    if (!action) return;
    form.setAttribute("data-busy", "1");
    var btn = form.querySelector('[type="submit"]');
    if (btn) btn.disabled = true;
    run(action, data)
      .then(function (res) {
        closeModal();
        ui.page = 1;
        paint();
        var msg = {
          cliente: "Cliente guardado correctamente.",
          aval: "Aval registrado correctamente.",
          prestamo: (data && data.id) ? "Préstamo actualizado. El cronograma se recalculó." : "Préstamo desembolsado. El cronograma ya quedó fijo.",
          pago:
            res && res.data && Number(res.data.mora || 0) > 0
              ? "Cobranza registrada con mora. Revise el comprobante."
              : "Cobranza registrada. Revise el comprobante.",
          caja: "Movimiento de caja registrado.",
          inv: "Inversionista guardado. El capital y las ganancias se llevan por separado.",
        }[kind] || "Operación registrada.";
        swalOk("Listo", msg).then(function () {
          if (kind === "pago" && res && res.data) showComprobante(res.data.id);
        });
      })
      .catch(actErr)
      .then(function () {
        form.removeAttribute("data-busy");
        if (btn) btn.disabled = false;
      });
  }

  function exportPack(tipo) {
    var titles = {
      clientes: "Registro de clientes",
      prestamos: "Préstamos otorgados",
      prestamos_otorgados: "Préstamos otorgados",
      prestamos_cancelados: "Préstamos cancelados",
      prestamos_pendientes: "Préstamos pendientes",
      cobranzas: "Cobranzas realizadas",
      ranking_mora: "Ranking de mora",
      cuotas_vencidas: "Cuotas vencidas",
      intereses: "Intereses efectivamente cobrados",
      gastos: "Gastos administrativos",
      ganancias: "Liquidaciones de ganancias",
      caja: "Movimientos de caja",
      capital: "Estado de capital",
      inversionistas: "Estado de cuenta de inversionistas",
    };
    var res = E.dispatch("reporte", db, { tipo: tipo, from: ui.from, to: ui.to });
    var raw = (res.data && res.data.rows) || [];
    var rows = [];
    var cols = [];
    if (tipo === "clientes") {
      cols = [
        { key: "dni", label: "DNI", width: 14 },
        { key: "apellidos", label: "Apellidos", width: 22 },
        { key: "nombres", label: "Nombres", width: 22 },
        { key: "celular", label: "Teléfono 1", width: 14 },
        { key: "tel2", label: "Teléfono 2", width: 14 },
        { key: "correo", label: "Correo", width: 24 },
        { key: "direccion", label: "Dirección", width: 28 },
      ];
      rows = raw.map(function (c) {
        return { dni: c.dni, apellidos: c.apellidos, nombres: c.nombres, celular: c.celular || "", tel2: c.ref1Telefono || "", correo: c.correo ? String(c.correo).toUpperCase() : "", direccion: c.direccion || "" };
      });
    } else if (tipo.indexOf("prestamo") === 0) {
      cols = [
        { key: "codigo", label: "Código", width: 20 },
        { key: "cliente", label: "Cliente", width: 26 },
        { key: "dni", label: "DNI", width: 12 },
        { key: "capital", label: "Capital (S/)", width: 14, num: true },
        { key: "tasa", label: "Tasa %", width: 10, num: true },
        { key: "cuotas", label: "Cuotas", width: 10, num: true },
        { key: "desembolso", label: "Desembolso", width: 14 },
        { key: "saldo", label: "Saldo (S/)", width: 14, num: true },
        { key: "estado", label: "Estado", width: 12 },
      ];
      rows = raw.map(function (p) {
        var c = clienteOf(p.clienteId);
        return {
          codigo: p.codigo,
          cliente: person(c),
          dni: c.dni || "",
          capital: p.capital,
          tasa: p.tasa,
          cuotas: p.nCuotas,
          desembolso: fmtDate(p.fechaDesembolso),
          saldo: E.prestamoSaldo(db, p.id),
          estado: p.estado,
        };
      });
    } else if (tipo === "cobranzas" || tipo === "intereses") {
      cols = [
        { key: "codigo", label: "Operación", width: 20 },
        { key: "fecha", label: "Fecha", width: 12 },
        { key: "cliente", label: "Cliente", width: 24 },
        { key: "importe", label: "Importe (S/)", width: 14, num: true },
        { key: "capital", label: "Capital (S/)", width: 14, num: true },
        { key: "interes", label: "Interés (S/)", width: 14, num: true },
        { key: "saldo", label: "Saldo (S/)", width: 14, num: true },
      ];
      rows = raw.map(function (c) {
        return {
          codigo: c.codigo,
          fecha: fmtDate(c.fecha),
          cliente: person(clienteOf(c.clienteId)),
          importe: c.importe,
          capital: c.capitalAmortizado,
          interes: c.interesCobrado,
          saldo: c.saldoPendiente,
        };
      });
    } else if (tipo === "ranking_mora") {
      cols = [
        { key: "puesto", label: "#", width: 8, num: true },
        { key: "dni", label: "DNI", width: 12 },
        { key: "cliente", label: "Cliente", width: 28 },
        { key: "celular", label: "Celular", width: 14 },
        { key: "veces", label: "Veces mora", width: 12, num: true },
        { key: "moraTotal", label: "Mora total (S/)", width: 14, num: true },
        { key: "ultimaFecha", label: "Última mora", width: 14 },
        { key: "prestamosActivos", label: "Prést. activos", width: 12, num: true },
        { key: "saldoPendiente", label: "Saldo (S/)", width: 14, num: true },
      ];
      rows = raw.map(function (r) {
        return {
          puesto: r.puesto,
          dni: r.dni || "",
          cliente: r.cliente || person({ nombres: r.nombres, apellidos: r.apellidos }),
          celular: r.celular || "",
          veces: r.veces,
          moraTotal: r.moraTotal,
          ultimaFecha: fmtDate(r.ultimaFecha),
          prestamosActivos: r.prestamosActivos,
          saldoPendiente: r.saldoPendiente,
        };
      });
    } else if (tipo === "cuotas_vencidas") {
      cols = [
        { key: "prestamo", label: "Préstamo", width: 20 },
        { key: "cliente", label: "Cliente", width: 24 },
        { key: "nro", label: "Cuota", width: 10, num: true },
        { key: "vence", label: "Vencimiento", width: 14 },
        { key: "monto", label: "Monto (S/)", width: 14, num: true },
        { key: "saldo", label: "Saldo (S/)", width: 14, num: true },
      ];
      rows = raw.map(function (c) {
        var p = E.find(db.prestamos, c.prestamoId) || {};
        return {
          prestamo: p.codigo || "",
          cliente: person(clienteOf(p.clienteId)),
          nro: c.nro,
          vence: fmtDate(c.fechaVencimiento),
          monto: c.monto,
          saldo: E.cuotaSaldo(c),
        };
      });
    } else if (tipo === "inversionistas") {
      cols = [
        { key: "dni", label: "DNI", width: 12 },
        { key: "nombre", label: "Inversionista", width: 26 },
        { key: "capital", label: "Capital vigente (S/)", width: 18, num: true },
        { key: "estado", label: "Estado", width: 12 },
      ];
      rows = raw.map(function (i) {
        return { dni: i.dni, nombre: person(i), capital: E.inversionistaCapital(db, i.id), estado: i.estado };
      });
    } else {
      cols = [
        { key: "fecha", label: "Fecha", width: 14 },
        { key: "tipo", label: "Tipo", width: 18 },
        { key: "descripcion", label: "Detalle", width: 32 },
        { key: "sentido", label: "Sentido", width: 12 },
        { key: "monto", label: "Monto (S/)", width: 14, num: true },
      ];
      rows = raw.map(function (m) {
        return { fecha: fmtDate(m.fecha || m.createdAt), tipo: m.tipo, descripcion: m.descripcion || "", sentido: m.sentido || m.estado || "", monto: m.monto };
      });
    }
    return {
      title: "IMPULSA FINANCIERA",
      subtitle: (titles[tipo] || "Reporte") + " · " + fmtDate(today()) + " · Uso interno",
      sheet: (titles[tipo] || "Reporte").slice(0, 31),
      columns: cols,
      rows: rows,
    };
  }

  function exportRows(kind) {
    var tipo = ui.report || "cobranzas";
    var pack = exportPack(tipo);
    if (!pack.rows.length) {
      swalInfo("Sin datos", "No hay registros para el filtro elegido.");
      return;
    }
    var meta = { title: pack.title, subtitle: pack.subtitle, sheet: pack.sheet, columns: pack.columns };
    var blob = kind === "pdf" ? root.ImpulsaReport.pdf(pack.rows, meta) : root.ImpulsaReport.xlsx(pack.rows, meta);
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "Impulsa-Financiera-" + tipo + "-" + today() + (kind === "pdf" ? ".pdf" : ".xlsx");
    a.click();
    toast(kind === "pdf" ? "PDF generado." : "Excel formal generado.");
  }

  function onAct(act, el) {
    var id = el.getAttribute("data-id") || "";
    if (act === "page") {
      ui.page = Number(el.getAttribute("data-page") || 1) || 1;
      paint();
      return;
    }
    if (act === "modal-close") return closeModal();
    if (act === "cliente-new") return clienteForm();
    if (act === "cliente-edit") return clienteForm(E.find(db.clientes, id));
    if (act === "cliente-hist") return showHistorial(id);
    if (act === "cliente-quitar") {
      return ask({
        title: "Quitar cliente",
        text: "Solo se permite si no tiene préstamos. Los avales libres del cliente también se retiran.",
        ok: "Quitar",
        danger: true,
        icon: "warning",
      }).then(function (ok) {
        if (!ok) return;
        return run("quitarCliente", { id: id })
          .then(function () {
            swalOk("Cliente retirado", "No tenía préstamos. El registro ya no figura en la cartera.");
            paint();
          })
          .catch(actErr);
      });
    }
    if (act === "aval-new") return avalForm();
    if (act === "aval-edit") return avalForm(E.find(db.avales, id));
    if (act === "aval-quitar") {
      return ask({
        title: "Quitar aval",
        text: "Solo se permite si no respalda ningún préstamo.",
        ok: "Quitar",
        danger: true,
        icon: "warning",
      }).then(function (ok) {
        if (!ok) return;
        return run("quitarAval", { id: id })
          .then(function () {
            swalOk("Aval retirado", "No estaba ligado a un préstamo.");
            paint();
          })
          .catch(actErr);
      });
    }
    if (act === "prestamo-new") {
      if (E.cajaSaldo(db) <= 0) {
        swalInfo("Caja sin capital", "Registre primero un aporte de capital en Caja. Sin saldo no se puede desembolsar un préstamo.");
        return;
      }
      return prestamoForm();
    }
    if (act === "prestamo-edit") {
      var preEdit = E.find(db.prestamos, id);
      if (!preEdit) return;
      return prestamoForm(preEdit);
    }
    if (act === "prestamo-ver") return showCronograma(id);
    if (act === "pago-new") return pagoForm(id);
    if (act === "pago-ver") return showComprobante(id);
    if (act === "pago-anular") {
      return ask({
        title: "Anular cobranza",
        text: "No se borra el registro: queda anulado en auditoría y se revierten cuotas y caja.",
        ok: "Anular",
        danger: true,
        icon: "warning",
      }).then(function (ok) {
        if (!ok) return;
        run("anularPago", { id: id })
          .then(function () {
            swalOk("Cobranza anulada", "El movimiento quedó en auditoría y las cuotas se reabrieron.");
            paint();
          })
          .catch(actErr);
      });
    }
    if (act === "caja-in") return cajaForm("ingreso");
    if (act === "caja-out") return cajaForm("egreso");
    if (act === "caja-anular") {
      return ask({
        title: "Anular movimiento",
        text: "El registro permanece. Solo cambia a anulado y se actualiza el saldo de caja.",
        ok: "Anular",
        danger: true,
        icon: "warning",
      }).then(function (ok) {
        if (!ok) return;
        run("anularMovimiento", { id: id })
          .then(function () {
            swalOk("Movimiento anulado", "El saldo de caja se actualizó. El registro sigue visible para auditoría.");
            paint();
          })
          .catch(actErr);
      });
    }
    if (act === "inv-new") return invForm();
    if (act === "inv-edit") return invForm(E.find(db.inversionistas, id));
    if (act === "inv-ver") return showInv(id);
    if (act === "inv-quitar") {
      return ask({
        title: "Quitar inversionista",
        text: "Solo se permite si no tiene capital, aportes ni liquidaciones.",
        ok: "Quitar",
        danger: true,
        icon: "warning",
      }).then(function (ok) {
        if (!ok) return;
        return run("quitarInversionista", { id: id })
          .then(function () {
            swalOk("Inversionista retirado", "No tenía capital ni historial financiero.");
            paint();
          })
          .catch(actErr);
      });
    }
    if (act === "inv-aporte" || act === "inv-dev") {
      var tipo = act === "inv-dev" ? "devolucion_inversionista" : "aporte_inversionista";
      openModal(act === "inv-dev" ? "Devolver capital" : "Registrar aporte", "Inversionista",
        '<form id="aporte-form" class="if-form" data-inv="' +
          esc(id) +
          '" data-tipo="' +
          esc(tipo) +
          '"><div class="form-grid form-grid-3">' +
          field("monto", "Monto S/", "number", "", { required: true, step: "0.01" }) +
          field("fecha", "Fecha", "date", today(), { required: true }) +
          "</div>" +
          modalActions(act === "inv-dev" ? "Registrar devolución" : "Registrar aporte") +
          "</form>"
      );
      return;
    }
    if (act === "inv-liq") {
      return ask({
        title: "Generar liquidación",
        text: "Se calcula según el acuerdo. No es una rentabilidad garantizada. Revise el monto antes de pagarla.",
        ok: "Generar",
        icon: "info",
      }).then(function (ok) {
        if (!ok) return;
        return run("generarLiquidacion", { inversionistaId: id })
          .then(function () {
            swalOk("Liquidación lista", "Revise el estado de cuenta y pague solo si el monto es correcto.");
            paint();
            showInv(id);
          })
          .catch(actErr);
      });
    }
    if (act === "inv-pagar") {
      return ask({
        title: "Pagar ganancia",
        text: "Se descontará de caja y quedará registrada como ganancia pagada, no como capital.",
        ok: "Pagar",
        icon: "question",
      }).then(function (ok) {
        if (!ok) return;
        return run("pagarLiquidacion", { id: id })
          .then(function () {
            swalOk("Ganancia pagada", "El capital del inversionista no cambia. Solo se registró la utilidad acordada.");
            paint();
          })
          .catch(actErr);
      });
    }
    if (act === "rep-run") {
      ui.report = ($("rep-tipo") && $("rep-tipo").value) || "cobranzas";
      ui.from = ($("rep-from") && $("rep-from").value) || "";
      ui.to = ($("rep-to") && $("rep-to").value) || "";
      ui.page = 1;
      paint();
      return;
    }
    if (act === "export-xlsx") return exportRows("xlsx");
    if (act === "export-pdf") return exportRows("pdf");
    if (act === "recibo-print") {
      root.print();
      return;
    }
  }

  function closeMenu() {
    var sidebar = $("sidebar");
    var backdrop = $("backdrop");
    if (sidebar) sidebar.classList.remove("open");
    if (backdrop) backdrop.classList.remove("show");
  }
  function closeHelloMenu() {
    var menu = $("hello-menu");
    var btn = $("hello-btn");
    if (menu) menu.hidden = true;
    if (btn) btn.setAttribute("aria-expanded", "false");
  }
  function closeNotices() {
    var panel = $("notice-panel");
    var btn = $("notice-btn");
    if (panel) panel.hidden = true;
    if (btn) btn.setAttribute("aria-expanded", "false");
  }
  function logoutPanel() {
    closeHelloMenu();
    closeMenu();
    closeModal();
    try {
      sessionStorage.removeItem(PANEL_KEY);
    } catch (err) {}
    session = null;
    showPanelLogin();
  }
  function panelOpen() {
    try {
      var raw = sessionStorage.getItem(PANEL_KEY);
      if (!raw) return false;
      session = JSON.parse(raw);
      return !!(session && session.id);
    } catch (err) {
      return false;
    }
  }
  function showPanelLogin() {
    if ($("panel-login")) return;
    var gate = document.createElement("div");
    gate.id = "panel-login";
    gate.className = "panel-login";
    gate.innerHTML =
      '<form class="panel-login-card" id="panel-login-form" autocomplete="off">' +
      '<img class="panel-login-brand" src="JL.jpeg" alt="Impulsa Financiera" />' +
      '<p class="panel-login-kicker">Impulsa Financiera</p>' +
      "<h1>Iniciar sesión</h1>" +
      '<p class="panel-login-lead">Acceso exclusivo del administrador.</p>' +
      '<label>Usuario<input id="panel-user" name="usuario" required autocomplete="username" value="Administrador" readonly /></label>' +
      '<label>Clave<input id="panel-pass" type="password" name="clave" required autocomplete="current-password" /></label>' +
      '<p class="panel-login-err" id="panel-login-err" hidden></p>' +
      '<button type="submit" id="panel-login-btn"><span class="panel-login-spin" id="panel-login-spin" hidden></span><span id="panel-login-label">Iniciar sesión</span></button></form>';
    document.body.appendChild(gate);
    $("panel-login-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = $("panel-login-btn");
      if (btn && btn.disabled) return;
      enableDesktopNotices();
      var err = $("panel-login-err");
      var spin = $("panel-login-spin");
      var label = $("panel-login-label");
      var payload = {
        usuario: "Administrador",
        clave: $("panel-pass").value,
      };
      if (btn) btn.disabled = true;
      spin.hidden = false;
      err.hidden = true;
      run("login", payload)
        .then(function (res) {
          session = res.data;
          try {
            sessionStorage.setItem(PANEL_KEY, JSON.stringify(session));
          } catch (ignore) {}
          gate.remove();
          if (!booted) boot();
          else paint();
          root.setTimeout(function () {
            welcomeAfterLogin();
          }, 40);
        })
        .catch(function (e2) {
          var msg = (e2 && e2.message) || "Usuario o clave incorrectos.";
          err.hidden = false;
          err.textContent = msg;
          swalErr(msg);
          if (btn) btn.disabled = false;
          if (spin) spin.hidden = true;
          if (label) label.textContent = "Iniciar sesión";
        });
    });
    root.setTimeout(function () {
      var p = $("panel-pass");
      if (p) p.focus();
    }, 30);
  }

  function boot() {
    if (booted) return;
    if (!panelOpen()) {
      showPanelLogin();
      return;
    }
    booted = true;
    if (location.protocol === "file:") {
      var fileWarn = $("file-warn");
      if (fileWarn) {
        fileWarn.hidden = false;
        fileWarn.classList.add("open", "is-err");
      }
    }
    if (!location.hash) location.hash = "#/dashboard";
    var search = $("q");
    var searchTimer = 0;
    if (search) {
      search.addEventListener("input", function () {
        ui.page = 1;
        root.clearTimeout(searchTimer);
        searchTimer = root.setTimeout(paint, 220);
      });
    }
    $("menu").addEventListener("click", function () {
      $("sidebar").classList.toggle("open");
      $("backdrop").classList.toggle("show");
    });
    $("backdrop").addEventListener("click", closeMenu);
    $("notice-btn").addEventListener("click", function (e) {
        e.stopPropagation();
      var panel = $("notice-panel");
      panel.hidden = !panel.hidden;
      $("notice-btn").setAttribute("aria-expanded", panel.hidden ? "false" : "true");
      if (!panel.hidden) enableDesktopNotices().then(function () { paintNotices(); });
    });
    if ($("notice-enable")) {
      $("notice-enable").addEventListener("click", function (e) {
        e.stopPropagation();
        enableDesktopNotices().then(function (ok) {
          paintNotices();
          if (ok) swalOk("Avisos activos", "Esta computadora le avisará cuando un cobro se acerque o esté vencido.");
          else swalInfo("Permiso necesario", "En el navegador, permita notificaciones para Impulsa Financiera.");
        });
      });
    }
    if (root.navigator && root.navigator.serviceWorker) {
      root.navigator.serviceWorker.addEventListener("message", function (e) {
        if (e.data && e.data.type === "open-cobranzas") location.hash = "#/cobranzas";
      });
    }
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && session) {
        paintNotices();
      }
    });
    document.addEventListener("click", function (e) {
      if (!e.target.closest(".notice")) closeNotices();
      if (!e.target.closest(".hello-wrap")) closeHelloMenu();
    });
    $("hello-btn").addEventListener("click", function (e) {
      e.stopPropagation();
      var menu = $("hello-menu");
      var open = menu.hidden;
      closeNotices();
      menu.hidden = !open;
      $("hello-btn").setAttribute("aria-expanded", open ? "true" : "false");
    });
    $("logout-btn").addEventListener("click", function () {
      ask({
        title: "Cerrar sesión",
        text: "Saldrá del panel. Los datos quedan en este dispositivo.",
        ok: "Salir",
        icon: "question",
          }).then(function (ok) {
        if (ok) logoutPanel();
      });
    });
    $("moves-eye").addEventListener("click", function () {
      movesPage = 1;
      paintMoves();
      $("moves-modal").classList.add("open");
      document.body.style.overflow = "hidden";
      closeMenu();
    });
    $("moves-close").addEventListener("click", function () {
      $("moves-modal").classList.remove("open");
      document.body.style.overflow = "";
    });
    $("moves-modal").addEventListener("click", function (e) {
      if (e.target.id === "moves-modal") {
        $("moves-modal").classList.remove("open");
        document.body.style.overflow = "";
      }
      var btn = e.target.closest("[data-moves-page]");
      if (btn && !btn.disabled) {
        movesPage = Number(btn.getAttribute("data-moves-page"));
        paintMoves();
      }
    });
    $("form-close").addEventListener("click", closeModal);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && $("form-modal") && $("form-modal").classList.contains("open")) closeModal();
    });
    $("rate-btn").addEventListener("click", function () {
      tasaForm();
    });
    $("refresh-btn").addEventListener("click", function () {
      var btn = $("refresh-btn");
      if (btn && btn.disabled) return;
      if (btn) {
        btn.disabled = true;
        btn.classList.add("is-spin");
      }
      reload()
        .then(function () {
          paint();
          toast("Datos actualizados.");
        })
        .catch(actErr)
        .then(function () {
          if (btn) {
            btn.disabled = false;
            btn.classList.remove("is-spin");
          }
        });
    });
    $("api-retry").addEventListener("click", function () {
      var btn = $("api-retry");
      if (btn && btn.disabled) return;
      if (btn) btn.disabled = true;
      reload()
        .then(function () {
        paint();
          toast("Datos actualizados.");
        })
        .catch(actErr)
        .then(function () {
          if (btn) btn.disabled = false;
        });
    });
    document.addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-act], a[data-act]");
      if (!btn) return;
      if (btn.tagName === "BUTTON" && btn.type === "submit") return;
        e.preventDefault();
      if (btn.disabled || btn.getAttribute("data-busy") === "1") return;
      onAct(btn.getAttribute("data-act"), btn);
    });
    document.addEventListener("submit", function (e) {
      var form = e.target;
      if (form.id === "tasa-form") {
        e.preventDefault();
        if (form.getAttribute("data-busy") === "1") return;
        var tasa = Number(formVal(form).tasaDefault);
        if (!isFinite(tasa) || tasa < 0 || tasa > 100) {
          swalErr("Indique un interés entre 0 y 100.");
        return;
      }
        form.setAttribute("data-busy", "1");
        var tasaBtn = form.querySelector('[type="submit"]');
        if (tasaBtn) tasaBtn.disabled = true;
        run("saveConfig", { tasaDefault: tasa })
          .then(function () {
            closeModal();
          paint();
            swalOk("Interés actualizado", "Los préstamos nuevos usarán " + tasa.toLocaleString("es-PE", { maximumFractionDigits: 2 }) + "%. Los desembolsos anteriores no cambian.");
          })
          .catch(actErr)
          .then(function () {
            form.removeAttribute("data-busy");
            if (tasaBtn) tasaBtn.disabled = false;
        });
        return;
      }
      if (form.id === "aporte-form") {
        e.preventDefault();
        if (form.getAttribute("data-busy") === "1") return;
        var payload = formVal(form);
        payload.inversionistaId = form.getAttribute("data-inv");
        payload.tipo = form.getAttribute("data-tipo");
        form.setAttribute("data-busy", "1");
        var apBtn = form.querySelector('[type="submit"]');
        if (apBtn) apBtn.disabled = true;
        run("registrarAporte", payload)
          .then(function () {
            var invId = payload.inversionistaId;
            closeModal();
            swalOk("Capital actualizado", payload.tipo === "devolucion_inversionista" ? "Se devolvió capital. No se registró como ganancia." : "El aporte quedó en caja, separado de las ganancias.");
          paint();
            showInv(invId);
          })
          .catch(actErr)
          .then(function () {
            form.removeAttribute("data-busy");
            if (apBtn) apBtn.disabled = false;
          });
        return;
      }
      if (form.id === "ent-form" || form.id === "loan-form" || form.id === "pay-form") {
        e.preventDefault();
        handleSubmit(form);
      }
    });
    document.addEventListener("input", function (e) {
      var el = e.target;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA") && el.closest(".if-form")) {
        var t = String(el.type || "").toLowerCase();
        if (t !== "password" && t !== "number" && t !== "date" && t !== "checkbox" && t !== "hidden" && el.name !== "dni" && el.name !== "celular" && el.name !== "ref1Telefono") {
          var next = t === "email" || el.name === "correo" ? String(el.value || "").toUpperCase() : String(el.value || "").toLocaleUpperCase("es-PE");
          if (el.value !== next) {
            var start = el.selectionStart;
            var end = el.selectionEnd;
            el.value = next;
            try {
              if (start != null) el.setSelectionRange(start, end);
            } catch (err) {}
          }
        }
      }
      if (e.target.closest("#loan-form")) refreshLoanPreview();
    });
    document.addEventListener("change", function (e) {
      if (e.target.closest("#loan-form")) {
        if (e.target.name === "clienteId") {
          var sel = document.querySelector('#loan-form select[name="avalId"]');
          if (sel) {
            var cur = sel.value;
            sel.innerHTML = avalesOpts(e.target.value)
              .map(function (o) {
                return '<option value="' + esc(o.id) + '"' + (o.id === cur ? " selected" : "") + ">" + esc(o.label) + "</option>";
              })
              .join("");
          }
        }
        refreshLoanPreview();
      }
      if (e.target.closest("#pay-form") && (e.target.name === "prestamoId" || e.target.name === "fecha" || e.target.name === "importe")) {
        refreshPayInfo();
      }
      if (e.target.id === "rep-tipo") {
        ui.report = e.target.value;
        ui.page = 1;
        paint();
        return;
      }
    });
    root.addEventListener("hashchange", function () {
      ui.page = 1;
      closeMenu();
      closeModal();
      paint();
    });
    paint();
    var pollTimer = 0;
    var pollMs = Number((root.ImpulsaConfig && root.ImpulsaConfig.pollMs) || 0);
    if (pollMs && root.ImpulsaApi.usesRemote()) {
      pollTimer = root.setInterval(function () {
        if (document.hidden || !session) return;
        reload()
          .then(paint)
      .catch(function () {});
      }, pollMs);
    }
    if (root.navigator && "serviceWorker" in root.navigator && location.protocol !== "file:") {
      root.setTimeout(function () {
        root.navigator.serviceWorker.register("./sw.js").catch(function () {});
      }, 1200);
    }
  }

  function softSync() {
    if (!session || !root.ImpulsaApi.usesRemote()) return Promise.resolve(db);
    return reload()
      .then(function () {
        paint();
        return db;
      })
      .catch(function () {
        return db;
      });
  }
  function start() {
    panelOpen();
    root.ImpulsaApi.loadLocal()
      .then(function (pack) {
        db = pack || db;
        if (!session) {
          showPanelLogin();
          return;
        }
        boot();
        softSync();
      })
      .catch(function () {
        if (!session) showPanelLogin();
        else boot();
      });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})(typeof window !== "undefined" ? window : globalThis);
