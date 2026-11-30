// Upscale status page enhancements: theme switcher (Light / Dark / System, like the apps), product group
// headings, search, quick filters and 90-day uptime bars. Works on top of Upptime's rendered page without touching its data.
;(function () {
  // GitHub API guard: unauthenticated visitors get 60 calls/hour per network. Cache every call to this repo
  // for 5 min, share in-flight calls, stop calling while rate limited, and serve the last saved copy instead
  // of failing (which would send visitors to the rate-limit page).
  var API = "https://api.github.com/repos/upscaletechnologies/upscale_web-status/"
  var TTL = 300000
  var PREFIX = "upscale-gh:"
  var LIMIT_KEY = "upscale-gh-limited-until"
  var native = window.fetch.bind(window)
  var inflight = {}
  function read(url) {
    try {
      return JSON.parse(localStorage.getItem(PREFIX + url) || "null")
    } catch (e) {
      return null
    }
  }
  function write(url, body) {
    try {
      localStorage.setItem(PREFIX + url, JSON.stringify({ at: Date.now(), body: body }))
    } catch (e) {}
  }
  function respond(body) {
    return new Response(body, { status: 200, headers: { "Content-Type": "application/json" } })
  }
  // Nothing saved and GitHub refused: an empty incident list keeps the normal page up (cards still show live
  // status from summary.json); anything else fails as before.
  function fallback(url) {
    if (/\/issues\?/.test(url)) {
      window.__upscaleLimited = true
      return new Response("[]", { status: 200, headers: { "Content-Type": "application/json", "X-Upscale-Empty": "1" } })
    }
    return new Response('{"message":"API rate limit exceeded"}', { status: 403 })
  }
  function limitedUntil() {
    try {
      return Number(localStorage.getItem(LIMIT_KEY) || 0)
    } catch (e) {
      return 0
    }
  }
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : input && input.url
    var method = ((init && init.method) || (input && input.method) || "GET").toUpperCase()
    if (!url || url.indexOf(API) !== 0 || method !== "GET") return native(input, init)
    var cached = read(url)
    if (cached && Date.now() - cached.at < TTL) return Promise.resolve(respond(cached.body))
    if (Date.now() < limitedUntil()) {
      return Promise.resolve(cached ? respond(cached.body) : fallback(url))
    }
    if (inflight[url]) {
      return inflight[url].then(function (b) {
        return b === null ? fallback(url) : respond(b)
      })
    }
    var p = native(input, init).then(
      function (res) {
        if (res.ok) {
          return res.text().then(function (body) {
            write(url, body)
            return body
          })
        }
        if (res.status === 403 || res.status === 429) {
          var reset = Number(res.headers.get("x-ratelimit-reset") || 0) * 1000
          try {
            localStorage.setItem(LIMIT_KEY, String(reset > Date.now() ? reset : Date.now() + 600000))
          } catch (e) {}
        }
        return cached ? cached.body : null
      },
      function () {
        return cached ? cached.body : null
      }
    )
    inflight[url] = p
    p.then(function () {
      delete inflight[url]
    })
    return p.then(function (b) {
      return b === null ? fallback(url) : respond(b)
    })
  }
})()

;(function () {
  var KEY = "upscale-status-theme"
  var root = document.documentElement

  // Theme: apply before paint (this script loads in <head>).
  function getTheme() {
    try {
      return localStorage.getItem(KEY) || "system"
    } catch (e) {
      return "system"
    }
  }
  function setTheme(t) {
    try {
      localStorage.setItem(KEY, t)
    } catch (e) {}
    applyTheme(t)
  }
  function applyTheme(t) {
    if (t === "light" || t === "dark") root.setAttribute("data-theme", t)
    else root.removeAttribute("data-theme")
    var btns = document.querySelectorAll(".u-theme button")
    for (var i = 0; i < btns.length; i++) btns[i].setAttribute("aria-pressed", String(btns[i].dataset.value === t))
  }
  applyTheme(getTheme())

  var ICONS = {
    light:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    dark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
    system:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8M12 17v4"/></svg>',
    search:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
  }

  function mountThemeSwitcher() {
    var nav = document.querySelector("nav ul")
    if (!nav || nav.querySelector(".u-theme")) return
    var li = document.createElement("li")
    var wrap = document.createElement("div")
    wrap.className = "u-theme"
    wrap.setAttribute("role", "group")
    wrap.setAttribute("aria-label", "Theme")
    ;[
      ["light", "Light"],
      ["dark", "Dark"],
      ["system", "System"],
    ].forEach(function (o) {
      var b = document.createElement("button")
      b.type = "button"
      b.dataset.value = o[0]
      b.setAttribute("aria-label", "Switch to " + o[1] + " theme")
      b.innerHTML = ICONS[o[0]] + "<span>" + o[1] + "</span>"
      b.addEventListener("click", function () {
        setTheme(o[0])
      })
      wrap.appendChild(b)
    })
    li.appendChild(wrap)
    nav.appendChild(li)
    applyTheme(getTheme())
  }

  // Filters: product + "issues only" + free-text search, kept in the URL so a filtered view can be shared.
  var params = new URLSearchParams(location.search)
  var state = { product: params.get("product") || "all", issues: params.get("issues") === "1", q: "" }

  function productOf(name) {
    return name.split(" · ")[0].trim()
  }
  function slug(s) {
    return s.toLowerCase().replace(/[^a-z0-9]+/g, "-")
  }
  function articles() {
    return Array.prototype.slice.call(document.querySelectorAll("section.live-status article"))
  }
  // Full name is kept in data-u-name; the row shows only the part after the product (heading says the product).
  function nameOf(a) {
    var link = a.querySelector("h4 a")
    if (!link) return ""
    var full = link.getAttribute("data-u-name")
    if (!full) {
      full = link.textContent.trim()
      link.setAttribute("data-u-name", full)
      link.setAttribute("title", full)
      var parts = full.split(" · ")
      if (parts.length > 1) link.textContent = parts.slice(1).join(" · ")
    }
    return full
  }
  function isIssue(a) {
    return a.classList.contains("down") || a.classList.contains("degraded")
  }

  function syncUrl() {
    var p = new URLSearchParams(location.search)
    state.product === "all" ? p.delete("product") : p.set("product", state.product)
    state.issues ? p.set("issues", "1") : p.delete("issues")
    var qs = p.toString()
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash)
  }

  function mountToolbar() {
    var section = document.querySelector("section.live-status")
    if (!section || !articles().length) return null
    var bar = document.querySelector(".u-toolbar")
    if (bar && bar.nextElementSibling === section) return bar
    if (bar) bar.remove()
    bar = document.createElement("div")
    bar.className = "u-toolbar"
    bar.innerHTML =
      '<label class="u-search">' +
      ICONS.search +
      '<input type="search" placeholder="Search services, e.g. ERP or API" aria-label="Search services" autocomplete="off" />' +
      "<kbd>/</kbd></label>" +
      '<div class="u-chips" role="group" aria-label="Filter by product"></div>'
    section.parentNode.insertBefore(bar, section)
    var input = bar.querySelector("input")
    input.value = state.q
    input.addEventListener("input", function () {
      state.q = input.value
      apply()
    })
    return bar
  }

  function renderChips(bar) {
    var chips = bar.querySelector(".u-chips")
    var all = articles()
    var groups = []
    all.forEach(function (a) {
      var g = productOf(nameOf(a))
      if (groups.indexOf(g) < 0) groups.push(g)
    })
    var issues = all.filter(isIssue).length
    var sig = groups.join("|") + "#" + issues + "#" + state.product + "#" + state.issues
    if (chips.dataset.sig === sig) return
    chips.dataset.sig = sig
    chips.innerHTML = ""
    function chip(label, value, extraClass, count) {
      var b = document.createElement("button")
      b.type = "button"
      b.className = "u-chip" + (extraClass ? " " + extraClass : "")
      b.textContent = label
      if (count !== undefined) {
        var c = document.createElement("span")
        c.className = "u-count"
        c.textContent = count
        b.appendChild(c)
      }
      return b
    }
    var allBtn = chip("All", "all")
    allBtn.setAttribute("aria-pressed", String(state.product === "all" && !state.issues))
    allBtn.addEventListener("click", function () {
      state.product = "all"
      state.issues = false
      apply()
    })
    chips.appendChild(allBtn)
    groups.forEach(function (g) {
      var b = chip(g, slug(g))
      b.setAttribute("aria-pressed", String(state.product === slug(g)))
      b.addEventListener("click", function () {
        state.product = state.product === slug(g) ? "all" : slug(g)
        apply()
      })
      chips.appendChild(b)
    })
    var iss = chip("Issues", "issues", "u-issues", issues)
    iss.dataset.has = String(issues > 0)
    iss.setAttribute("aria-pressed", String(state.issues))
    iss.addEventListener("click", function () {
      state.issues = !state.issues
      apply()
    })
    chips.appendChild(iss)
  }

  var applying = false
  function apply() {
    if (applying) return
    applying = true
    try {
      mountThemeSwitcher()
      rateLimitPage()
      if (detailSlug()) renderBars()
      var bar = mountToolbar()
      if (!bar) return
      renderBars()
      renderChips(bar)
      renderFresh()
      renderLimited()
      var q = state.q.trim().toLowerCase()
      var prev = null
      var last = null
      var shown = 0
      articles().forEach(function (a) {
        var name = nameOf(a)
        var g = productOf(name)
        var match =
          (state.product === "all" || slug(g) === state.product) &&
          (!state.issues || isIssue(a)) &&
          (!q || name.toLowerCase().indexOf(q) >= 0)
        if (match) {
          a.removeAttribute("data-u-hidden")
          shown++
          a.setAttribute("data-u-group", g)
          if (g !== prev) {
            a.setAttribute("data-u-group-start", "")
            if (last) last.setAttribute("data-u-group-end", "")
          } else a.removeAttribute("data-u-group-start")
          a.removeAttribute("data-u-group-end")
          prev = g
          last = a
        } else {
          a.setAttribute("data-u-hidden", "")
          a.removeAttribute("data-u-group-start")
          a.removeAttribute("data-u-group-end")
        }
      })
      if (last) last.setAttribute("data-u-group-end", "")
      var empty = document.querySelector(".u-empty")
      var section = document.querySelector("section.live-status")
      if (!shown) {
        if (!empty) {
          empty = document.createElement("div")
          empty.className = "u-empty"
          var axis = document.querySelector("section.live-status + .u-axis")
          section.parentNode.insertBefore(empty, (axis || section).nextSibling)
        }
        empty.textContent = state.issues ? "No current issues. Everything matching your filter is up." : "No services match your search."
      } else if (empty) empty.remove()
      syncUrl()
    } finally {
      applying = false
    }
  }

  // Freshness: "Last checked" line + a non-intrusive "new results" pill (raw data is CDN-cached ~5 min).
  var DATA = "https://raw.githubusercontent.com/upscaletechnologies/upscale_web-status/master/history/"
  var loadedAt = null
  var latest = null
  function ago(d) {
    var m = Math.round((Date.now() - d.getTime()) / 60000)
    return m < 1 ? "just now" : m === 1 ? "1 minute ago" : m < 60 ? m + " minutes ago" : Math.round(m / 60) + " h ago"
  }
  // Last completed check = latest successful Uptime CI run (Upptime only rewrites data files on status change).
  // Cached 5 min per visitor so this adds at most ~12 GitHub API calls an hour.
  var RUNS = "https://api.github.com/repos/upscaletechnologies/upscale_web-status/actions/workflows/uptime.yml/runs?status=success&per_page=1"
  var CACHE = "upscale-status-lastcheck"
  function fetchLastChecked() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE) || "null")
      if (c && Date.now() - c.at < 300000) return Promise.resolve(new Date(c.v))
    } catch (e) {}
    return fetch(RUNS, { headers: { Accept: "application/vnd.github+json" } })
      .then(function (r) {
        return r.ok ? r.json() : null
      })
      .then(function (j) {
        var run = j && j.workflow_runs && j.workflow_runs[0]
        if (!run) return null
        var v = run.updated_at
        try {
          localStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), v: v }))
        } catch (e) {}
        return new Date(v)
      })
      .catch(function () {
        return null
      })
  }
  function renderFresh() {
    var bar = document.querySelector(".u-toolbar")
    if (!bar || !latest) return
    var el = document.querySelector(".u-fresh")
    if (!el) {
      el = document.createElement("div")
      el.className = "u-fresh"
      el.innerHTML = '<span class="u-fresh-text"></span> <button type="button" class="u-refresh">Refresh</button>'
      el.querySelector("button").addEventListener("click", function () {
        location.reload()
      })
      bar.parentNode.insertBefore(el, bar)
    }
    var newer = loadedAt && latest > loadedAt
    el.classList.toggle("u-fresh-new", !!newer)
    el.querySelector(".u-fresh-text").textContent = newer
      ? "Newer check results are available."
      : "Last check " + ago(latest) + ". Checks run about every 5 minutes."
  }
  // While GitHub's hourly limit is used up, say when incident details and uptime bars return.
  function renderLimited() {
    var until = 0
    try {
      until = Number(localStorage.getItem("upscale-gh-limited-until") || 0)
    } catch (e) {}
    var note = document.querySelector(".u-limited")
    if (until <= Date.now()) {
      if (note) note.remove()
      return
    }
    var bar = document.querySelector(".u-toolbar")
    if (!bar) return
    if (!note) {
      note = document.createElement("div")
      note.className = "u-limited"
    }
    if (note.nextElementSibling !== bar) bar.parentNode.insertBefore(note, bar)
    var when = new Date(until).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    note.textContent = "Incident details and uptime history are paused on your network until " + when + ". The status of each service below is still live."
  }
  function pollFresh() {
    if (document.hidden) return
    fetchLastChecked().then(function (d) {
      if (!d) return
      if (!loadedAt) loadedAt = d
      latest = d
      renderFresh()
    })
  }
  pollFresh()
  setInterval(pollFresh, 60000)
  setInterval(function () {
    renderFresh()
    renderLimited()
  }, 20000)
  document.addEventListener("visibilitychange", pollFresh)


  // Uptime bars: one bar per day for the last 90 days, built from incident issues (labels: status + slug).
  // Response time stays recorded in the repo data but is not shown publicly.
  var DAYS = 90
  var START = Date.UTC(2026, 10, 30) // monitoring started 30 Nov 2026; earlier days show "No data"
  var ISSUES = "https://api.github.com/repos/upscaletechnologies/upscale_web-status/issues?state=all&labels=status&per_page=100"
  var ICACHE = "upscale-status-incidents"
  var incidents = null
  function fetchIncidents() {
    try {
      var c = JSON.parse(localStorage.getItem(ICACHE) || "null")
      if (c && Date.now() - c.at < 300000) return Promise.resolve(c.v)
    } catch (e) {}
    return fetch(ISSUES, { headers: { Accept: "application/vnd.github+json" } })
      .then(function (r) {
        return r.ok && !r.headers.get("X-Upscale-Empty") ? r.json() : null
      })
      .then(function (list) {
        if (!list) return null
        var v = list.map(function (i) {
          return {
            labels: i.labels.map(function (l) {
              return l.name
            }),
            from: Date.parse(i.created_at),
            to: i.closed_at ? Date.parse(i.closed_at) : null,
          }
        })
        try {
          localStorage.setItem(ICACHE, JSON.stringify({ at: Date.now(), v: v }))
        } catch (e) {}
        return v
      })
      .catch(function () {
        return null
      })
  }
  function slugFromHref(href) {
    var m = /history\/([^/?#]+)/.exec(href || "")
    return m ? m[1] : null
  }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  function dayLabel(t) {
    var d = new Date(t)
    return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear()
  }
  function fmtMin(m) {
    return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min"
  }
  // Minutes of downtime per UTC day for one service, oldest first.
  function daysFor(slugName) {
    var today = new Date()
    var end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) + 86400000
    var out = []
    for (var i = DAYS - 1; i >= 0; i--) {
      var ds = end - (i + 1) * 86400000
      var de = ds + 86400000
      var mins = 0
      ;(incidents || []).forEach(function (inc) {
        if (inc.labels.indexOf(slugName) < 0) return
        var a = Math.max(inc.from, ds)
        var b = Math.min(inc.to || Date.now(), de)
        if (b > a) mins += Math.round((b - a) / 60000)
      })
      out.push({ t: ds, mins: Math.min(mins, 1440), noData: de <= START })
    }
    return out
  }
  function barsHtml(days) {
    return days
      .map(function (d) {
        var cls = d.noData ? "nodata" : d.mins === 0 ? "ok" : d.mins < 60 ? "minor" : "major"
        var tip = dayLabel(d.t) + ": " + (d.noData ? "Before monitoring started" : d.mins === 0 ? "No downtime" : fmtMin(d.mins) + " of downtime")
        return '<i class="u-bar u-' + cls + '" title="' + tip + '" aria-label="' + tip + '"></i>'
      })
      .join("")
  }
  function renderBars() {
    if (!incidents) return
    articles().forEach(function (a) {
      var link = a.querySelector("h4 a")
      var s = link && slugFromHref(link.getAttribute("href"))
      if (!s) return
      var el = a.querySelector(".u-bars")
      if (!el) {
        el = document.createElement("div")
        el.className = "u-bars"
        a.appendChild(el)
      }
      var html = barsHtml(daysFor(s))
      if (el.dataset.sig !== html.length + ":" + html.slice(-400)) {
        el.innerHTML = html
        el.dataset.sig = html.length + ":" + html.slice(-400)
      }
    })
    // Axis sits right under the list.
    var section = document.querySelector("section.live-status")
    if (section) {
      var ax = document.querySelector(".u-axis:not(.u-detail .u-axis)")
      if (!ax) {
        ax = document.createElement("div")
        ax.className = "u-axis"
        ax.innerHTML = '<span class="u-axis-from"></span><span>Today</span>'
      }
      if (section.nextElementSibling !== ax) section.parentNode.insertBefore(ax, section.nextSibling)
    }
    var detail = detailSlug()
    if (detail) renderDetail(detail)
  }
  // Service page (/history/<slug>): uptime bars and incident count instead of the response-time chart.
  function detailSlug() {
    return /^\/history\/[^/]+\/?$/.test(location.pathname) ? location.pathname.split("/")[2] : null
  }
  function renderDetail(s) {
    var main = document.querySelector("main")
    var first = main && main.querySelector("section")
    if (!first) return
    var box = main.querySelector(".u-detail")
    if (!box) {
      box = document.createElement("section")
      box.className = "u-detail"
      box.innerHTML =
        '<h2>Uptime, last 90 days</h2><div class="u-bars"></div><div class="u-axis"><span class="u-axis-from"></span><span>Today</span></div><p class="u-detail-note"></p>'
      first.parentNode.insertBefore(box, first.nextSibling)
    }
    var days = daysFor(s)
    var html = barsHtml(days)
    var bars = box.querySelector(".u-bars")
    if (bars.innerHTML.length !== html.length) bars.innerHTML = html
    var count = (incidents || []).filter(function (i) {
      return i.labels.indexOf(s) >= 0 && (i.to || Date.now()) > Date.now() - DAYS * 86400000
    }).length
    box.querySelector(".u-detail-note").textContent =
      count === 0 ? "No incidents in the last 90 days." : count === 1 ? "1 incident in the last 90 days, listed below." : count + " incidents in the last 90 days, listed below."
  }
  function loadIncidents() {
    if (document.hidden) return
    fetchIncidents().then(function (v) {
      if (!v) return
      incidents = v
      renderBars()
    })
  }
  loadIncidents()
  setInterval(loadIncidents, 300000)

  // Rate-limit page: replace GitHub token instructions with a retry and the current status from raw data.
  function rateLimitPage() {
    if (location.pathname.indexOf("rate-limit-exceeded") < 0 || document.querySelector(".u-rl")) return
    root.classList.add("u-ratelimit")
    var main = document.querySelector("main")
    if (!main) return
    var box = document.createElement("div")
    box.className = "u-rl"
    var until = 0
    try {
      until = Number(localStorage.getItem("upscale-gh-limited-until") || 0)
    } catch (e) {}
    var when = until > Date.now() ? new Date(until).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null
    box.innerHTML = '<p class="u-rl-when"></p><button type="button" class="u-chip" aria-pressed="true">Try again</button><ul class="u-rl-list"></ul>'
    box.querySelector(".u-rl-when").textContent = when
      ? "Full details are back by " + when + ". The current status of each service is below."
      : "The current status of each service is below."

    box.querySelector("button").addEventListener("click", function () {
      location.href = "/"
    })
    main.appendChild(box)
    fetch(DATA + "summary.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) {
        return r.json()
      })
      .then(function (sites) {
        var ul = box.querySelector("ul")
        sites.forEach(function (s) {
          var li = document.createElement("li")
          li.className = "u-rl-" + s.status
          li.textContent = s.name + ": " + (s.status === "up" ? "Operational" : s.status === "degraded" ? "Degraded" : "Down")
          ul.appendChild(li)
        })
      })
      .catch(function () {})
  }

  // "/" focuses search, Escape clears it.
  document.addEventListener("keydown", function (e) {
    var input = document.querySelector(".u-search input")
    if (!input) return
    if (e.key === "/" && document.activeElement !== input && !/input|textarea/i.test((document.activeElement || {}).tagName)) {
      e.preventDefault()
      input.focus()
    } else if (e.key === "Escape" && document.activeElement === input) {
      input.value = ""
      state.q = ""
      apply()
      input.blur()
    }
  })

  // Upptime renders client-side and re-renders on navigation / range change: re-apply on DOM changes.
  var pending = false
  function schedule() {
    if (pending) return
    pending = true
    requestAnimationFrame(function () {
      pending = false
      apply()
    })
  }
  function start() {
    apply()
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var t = muts[i].target
        if (t.closest && t.closest(".u-toolbar, .u-theme, .u-empty, .u-fresh, .u-rl, .u-bars, .u-axis, .u-detail, .u-limited")) continue
        schedule()
        return
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] })
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start)
  else start()
})()
