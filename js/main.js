/* Page behaviour below the film: reveals, nav state, counters, booking. */

(() => {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ── reveal on scroll ── */
  const revealEls = [...document.querySelectorAll("[data-reveal]")];
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add("in")),
    { threshold: 0.15 }
  );
  revealEls.forEach((el) => io.observe(el));
  // IO can skip elements on instant jumps (anchor links) — catch anything on screen
  const revealNow = () => {
    for (const el of revealEls) {
      if (el.classList.contains("in")) continue;
      const r = el.getBoundingClientRect();
      if (r.top < innerHeight * 0.94 && r.bottom > 0) el.classList.add("in");
    }
  };

  /* ── nav: solid + section links once the film is over ── */
  const nav = document.getElementById("brandnav");
  const track = document.getElementById("track");
  const filmEnd = () => (track ? track.offsetHeight : innerHeight) - innerHeight;
  const onScroll = () => {
    nav.classList.toggle("on", scrollY > filmEnd() * 0.97);
    revealNow();
  };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  onScroll();

  /* ── count-up numbers ── */
  const fmt = (v, dec) =>
    dec ? v.toFixed(dec) : Math.round(v).toLocaleString("en-US");
  const counters = document.querySelectorAll("[data-count]");
  const cio = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      cio.unobserve(e.target);
      const el = e.target, end = +el.dataset.count, dec = +(el.dataset.decimals || 0);
      if (reduced) { el.textContent = fmt(end, dec); continue; }
      const t0 = performance.now(), dur = 1600;
      const step = (now) => {
        const k = Math.min((now - t0) / dur, 1);
        el.textContent = fmt(end * (1 - (1 - k) ** 3), dec);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
  }, { threshold: 0.6 });
  counters.forEach((c) => cio.observe(c));

  /* ── booking: hand the request to WhatsApp or SMS, prefilled ──
     The old form only showed a thank-you and sent nothing; this one puts
     the patient's details into a message to the clinic number. */
  const CLINIC_INTL = "923155019135";
  const form = document.getElementById("bookForm");
  const err = document.getElementById("formError");
  const done = document.getElementById("formDone");
  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const via = (e.submitter && e.submitter.value) || "whatsapp";
      const f = form.elements;
      const required = [f.name, f.phone, f.day];
      let ok = true;
      for (const el of required) {
        const bad = !el.value.trim();
        el.setAttribute("aria-invalid", bad ? "true" : "false");
        if (bad && ok) { el.focus(); ok = false; }
      }
      err.hidden = ok;
      if (!ok) return;

      const lines = [
        "Assalam-o-Alaikum. I would like to request an appointment with Dr. Tauqir Ahmad at Ayub Teaching Hospital.",
        "",
        `Name: ${f.name.value.trim()}`,
        `Phone: ${f.phone.value.trim()}`,
        `Preferred day: ${f.day.value}`,
      ];
      if (f.reason.value.trim()) lines.push(`Reason for visit: ${f.reason.value.trim()}`);
      const text = encodeURIComponent(lines.join("\n"));
      const url = via === "sms"
        ? `sms:+${CLINIC_INTL}?&body=${text}`
        : `https://wa.me/${CLINIC_INTL}?text=${text}`;
      if (via === "sms") window.location.href = url;
      else window.open(url, "_blank", "noopener");
      done.hidden = false;
    });
    form.addEventListener("input", (e) => {
      if (e.target.getAttribute("aria-invalid") === "true" && e.target.value.trim()) {
        e.target.setAttribute("aria-invalid", "false");
      }
    });
  }

  /* ── footer year ── */
  const y = document.getElementById("year");
  if (y) y.textContent = new Date().getFullYear();
})();
