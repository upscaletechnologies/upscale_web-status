// Upscale status page enhancements: theme switcher (Light / Dark / System, like the apps), product group
// headings, search and quick filters. Works on top of Upptime's rendered page without touching its data.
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
  function nameOf(a) {
    var link = a.querySelector("h4 a")
    return link ? link.textContent.trim() : ""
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
      var bar = mountToolbar()
      if (!bar) return
      renderChips(bar)
      renderFresh()
      var q = state.q.trim().toLowerCase()
      var prev = null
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
          if (g !== prev) a.setAttribute("data-u-group-start", "")
          else a.removeAttribute("data-u-group-start")
          prev = g
        } else {
          a.setAttribute("data-u-hidden", "")
          a.removeAttribute("data-u-group-start")
        }
      })
      var empty = document.querySelector(".u-empty")
      var section = document.querySelector("section.live-status")
      if (!shown) {
        if (!empty) {
          empty = document.createElement("div")
          empty.className = "u-empty"
          section.parentNode.insertBefore(empty, section.nextSibling)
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
  setInterval(renderFresh, 20000)
  document.addEventListener("visibilitychange", pollFresh)

  // Rate-limit page: replace GitHub token instructions with a retry and the current status from raw data.
  function rateLimitPage() {
    if (location.pathname.indexOf("rate-limit-exceeded") < 0 || document.querySelector(".u-rl")) return
    root.classList.add("u-ratelimit")
    var main = document.querySelector("main")
    if (!main) return
    var box = document.createElement("div")
    box.className = "u-rl"
    box.innerHTML = '<button type="button" class="u-chip" aria-pressed="true">Try again</button><ul class="u-rl-list"></ul>'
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
        if (t.closest && t.closest(".u-toolbar, .u-theme, .u-empty, .u-fresh, .u-rl")) continue
        schedule()
        return
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] })
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start)
  else start()
})()
