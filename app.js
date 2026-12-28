(function() {

  /* BRANDED INTRO */
  var pageLoader = document.getElementById("preloader");
  var loaderStartedAt = Date.now();
  var loaderDismissalScheduled = false;
  function dismissPageLoader() {
    if (!pageLoader || loaderDismissalScheduled) return;
    loaderDismissalScheduled = true;
    var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var remainingTime = reducedMotion ? 0 : Math.max(0, 520 - (Date.now() - loaderStartedAt));
    window.setTimeout(function() {
      pageLoader.classList.add("done");
    }, remainingTime);
  }
  if (pageLoader) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.readyState === "complete") {
      dismissPageLoader();
    } else {
      window.addEventListener("load", dismissPageLoader, { once: true });
    }
    window.setTimeout(dismissPageLoader, 1400);
  }

  var routeTransitionPending = false;
  document.addEventListener("click", function(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!link || link.target && link.target !== "_self" || link.hasAttribute("download")) return;
    var destination = new URL(link.href, window.location.href);
    if (destination.origin !== window.location.origin || destination.pathname === window.location.pathname) return;
    if (!pageLoader) return;
    event.preventDefault();
    if (routeTransitionPending) return;
    routeTransitionPending = true;
    pageLoader.classList.remove("done");
    var transitionDelay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 140;
    window.setTimeout(function() {
      window.location.assign(destination.href);
    }, transitionDelay);
  });

  /* HAMBURGER */
  var ham = document.getElementById("ham");
  var mob = document.getElementById("mob");
  function setMobileMenuOpen(isOpen) {
    mob.classList.toggle("open", isOpen);
    document.body.classList.toggle("menu-open", isOpen);
    mob.setAttribute("aria-hidden", String(!isOpen));
    ham.classList.toggle("active", isOpen);
    ham.setAttribute("aria-expanded", String(isOpen));
    if (isOpen && varaPanel && !varaPanel.hidden) setVaraOpen(false, false);
  }
  ham.addEventListener("click", function() {
    setMobileMenuOpen(!mob.classList.contains("open"));
  });
  document.querySelectorAll(".ncl").forEach(function(l) {
    l.addEventListener("click", function() {
      setMobileMenuOpen(false);
    });
  });

  function cueSection(section) {
    if (!section || !section.classList.contains("section")) return;
    section.classList.remove("section-arriving");
    void section.offsetWidth;
    section.classList.add("section-arriving");
    window.setTimeout(function() {
      section.classList.remove("section-arriving");
    }, 650);
  }
  document.querySelectorAll('a[href^="#"]').forEach(function(link) {
    link.addEventListener("click", function() {
      var targetId = link.getAttribute("href").slice(1);
      cueSection(document.getElementById(targetId));
    });
  });

  /* BACK TO TOP */
  var btt = document.getElementById("btt");
  window.addEventListener("scroll", function() {
    btt.classList.toggle("show", window.scrollY > 400);
  });

  /* SCROLL ROADMAP */
  var map = document.getElementById("scrollMap");
  var mapPath = document.getElementById("mapRoadProgress");
  if (mapPath) {
  var mapRunner = document.getElementById("mapRunner");
  var mapPercent = document.getElementById("mapPercent");
  var mapDirection = document.getElementById("mapDirection");
  var mapSteps = Array.prototype.slice.call(document.querySelectorAll(".map-step"));
  var mapStops = Array.prototype.slice.call(document.querySelectorAll(".map-stop"));
  var mapTargets = mapSteps.map(function(step) {
    return document.getElementById(step.getAttribute("data-target"));
  });
  var mapLength = mapPath.getTotalLength();
  var mapNodeLengths = mapStops.map(function(stop) {
    var x = Number(stop.getAttribute("cx"));
    var y = Number(stop.getAttribute("cy"));
    var closestLength = 0;
    var closestDistance = Infinity;
    for (var i = 0; i <= 1000; i++) {
      var length = mapLength * i / 1000;
      var point = mapPath.getPointAtLength(length);
      var distance = Math.pow(point.x - x, 2) + Math.pow(point.y - y, 2);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestLength = length;
      }
    }
    return closestLength;
  });
  var mapStagePositions = [];
  var mapLastScrollY = window.scrollY;
  var mapDirectionText = "↕ Scroll to travel";
  var mapFramePending = false;

  function measureMapStages() {
    var maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    var previousPosition = 0;
    mapStagePositions = mapTargets.map(function(target, index) {
      if (index === 0 || !target) return previousPosition;
      var position = target.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.36;
      previousPosition = Math.max(previousPosition, Math.min(maxScroll, position));
      return previousPosition;
    });
    return maxScroll;
  }

  function mapDistanceAt(scrollY, maxScroll) {
    for (var i = 0; i < mapStagePositions.length; i++) {
      var start = mapStagePositions[i];
      var end = i + 1 < mapStagePositions.length ? mapStagePositions[i + 1] : maxScroll;
      var startDistance = mapNodeLengths[i];
      var endDistance = i + 1 < mapNodeLengths.length ? mapNodeLengths[i + 1] : mapLength;
      if (end <= start) {
        if (scrollY >= end) continue;
        return startDistance;
      }
      if (scrollY < end || i === mapStagePositions.length - 1) {
        var fraction = Math.max(0, Math.min(1, (scrollY - start) / (end - start)));
        return startDistance + (endDistance - startDistance) * fraction;
      }
    }
    return mapLength;
  }

  function updateMap() {
    mapFramePending = false;
    var scrollY = window.scrollY;
    var maxScroll = measureMapStages();
    var pathDistance = mapDistanceAt(scrollY, maxScroll);
    var progress = mapLength ? pathDistance / mapLength : 0;
    var point = mapPath.getPointAtLength(pathDistance);
    var activeStep = 0;

    map.style.setProperty("--journey-progress", progress);
    mapRunner.setAttribute("cx", point.x);
    mapRunner.setAttribute("cy", point.y);
    mapPercent.textContent = String(Math.round(progress * 100)).padStart(2, "0") + "%";
    mapStagePositions.forEach(function(position, index) {
      if (scrollY >= position) activeStep = index;
    });
    mapSteps.forEach(function(step, index) {
      step.classList.toggle("active", index === activeStep);
      step.classList.toggle("passed", index < activeStep);
      if (index === activeStep) step.setAttribute("aria-current", "step");
      else step.removeAttribute("aria-current");
    });
    mapStops.forEach(function(stop, index) {
      stop.classList.toggle("active", index === activeStep);
      stop.classList.toggle("passed", index < activeStep);
    });
    map.classList.toggle("visible", scrollY > 240);
    mapDirection.textContent = mapDirectionText;
  }

  window.addEventListener("scroll", function() {
    if (window.scrollY !== mapLastScrollY) {
      mapDirectionText = window.scrollY > mapLastScrollY ? "↓ Building" : "↑ Rewinding";
      mapLastScrollY = window.scrollY;
    }
    if (!mapFramePending) {
      mapFramePending = true;
      window.requestAnimationFrame(updateMap);
    }
  });
  window.addEventListener("resize", function() {
    if (!mapFramePending) {
      mapFramePending = true;
      window.requestAnimationFrame(updateMap);
    }
  });
  mapSteps.forEach(function(step) {
    step.addEventListener("click", function() {
      var target = document.getElementById(step.getAttribute("data-target"));
      if (!target) return;
      cueSection(target);
      var behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
      window.scrollTo({ top: Math.max(0, target.getBoundingClientRect().top + window.scrollY - 92), behavior: behavior });
    });
  });
  updateMap();
  }

  /* VARA PROJECT GUIDE */
  var varaLauncher = document.getElementById("varaLauncher");
  var varaNavLauncher = document.getElementById("varaNavLauncher");
  var varaPanel = document.getElementById("varaPanel");
  var varaConversation = document.getElementById("varaConversation");
  var varaForm = document.getElementById("varaForm");
  var varaInput = document.getElementById("varaInput");
  var varaSend = document.getElementById("varaSend");
  var varaSuggestions = Array.prototype.slice.call(document.querySelectorAll(".vara-suggestion"));
  var varaHistory = [];
  var varaReturnFocus = null;

  function setVaraOpen(isOpen, restoreFocus) {
    varaPanel.hidden = !isOpen;
    varaLauncher.setAttribute("aria-expanded", String(isOpen));
    varaNavLauncher.setAttribute("aria-expanded", String(isOpen));
    if (isOpen) {
      varaReturnFocus = document.activeElement;
      varaInput.focus();
    } else {
      if (restoreFocus && varaReturnFocus instanceof HTMLElement) varaReturnFocus.focus();
      varaReturnFocus = null;
    }
  }

  function appendVaraMessage(role, message, isError) {
    var bubble = document.createElement("div");
    bubble.className = "vara-bubble " + (isError ? "vara-bubble-error" : "vara-bubble-" + role);
    bubble.textContent = message;
    varaConversation.appendChild(bubble);
    varaConversation.scrollTop = varaConversation.scrollHeight;
    return bubble;
  }

  function appendVaraFallbackActions() {
    var actions = document.createElement("div");
    actions.className = "vara-error-actions";

    var whatsapp = document.createElement("a");
    whatsapp.href = "https://wa.me/233545326363?text=Hi%20Softvara%2C%20I%20need%20help%20with%20a%20project.";
    whatsapp.target = "_blank";
    whatsapp.rel = "noopener noreferrer";
    whatsapp.textContent = "WhatsApp Softvara";

    var email = document.createElement("a");
    email.href = "mailto:softvara328@gmail.com?subject=Question%20for%20Softvara";
    email.textContent = "Email us";

    actions.appendChild(whatsapp);
    actions.appendChild(email);
    varaConversation.appendChild(actions);
    varaConversation.scrollTop = varaConversation.scrollHeight;
  }

  async function sendVaraMessage(message) {
    var content = message.trim();
    if (!content || varaSend.disabled) return;

    var requestHistory = varaHistory.concat({ role: "user", content: content }).slice(-12);
    appendVaraMessage("user", content);
    varaInput.value = "";
    varaInput.disabled = true;
    varaSend.disabled = true;
    varaConversation.setAttribute("aria-busy", "true");
    var pendingMessage = appendVaraMessage("assistant", "Vara is thinking...");

    try {
      var response = await fetch("/api/vara", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: requestHistory })
      });
      var result;
      try {
        result = await response.json();
      } catch {
        throw new Error("Vara couldn't connect just now. Please try again later.");
      }
      if (!response.ok) throw new Error(result.error || "Vara couldn't answer just now. Please try again.");
      if (typeof result.reply !== "string" || !result.reply.trim()) {
        throw new Error("Vara couldn't answer just now. Please try again.");
      }
      varaHistory = requestHistory.concat({ role: "assistant", content: result.reply }).slice(-12);
      pendingMessage.textContent = result.reply;
    } catch (error) {
      pendingMessage.classList.add("vara-bubble-error");
      pendingMessage.classList.remove("vara-bubble-assistant");
      pendingMessage.textContent = error instanceof TypeError
        ? "Vara is temporarily unavailable. You can reach the Softvara team directly."
        : error.message;
      appendVaraFallbackActions();
    } finally {
      varaInput.disabled = false;
      varaSend.disabled = false;
      varaConversation.setAttribute("aria-busy", "false");
      varaInput.focus();
    }
  }

  varaLauncher.addEventListener("click", function() {
    setVaraOpen(varaPanel.hidden, true);
  });
  function openVara() {
    if (mob.classList.contains("open")) setMobileMenuOpen(false);
    if (varaPanel.hidden) setVaraOpen(true, true);
    else varaInput.focus();
  }
  var waAskVara = document.getElementById("waAskVara");
  var heroAskVara = document.getElementById("heroAskVara");
  if (waAskVara) waAskVara.addEventListener("click", openVara);
  if (heroAskVara) heroAskVara.addEventListener("click", openVara);
  varaNavLauncher.addEventListener("click", openVara);
  document.getElementById("varaClose").addEventListener("click", function() {
    setVaraOpen(false, true);
  });
  var heroSection = document.getElementById("hero");
  if ("IntersectionObserver" in window && heroSection) {
    varaLauncher.classList.add("is-in-hero");
    var heroVaraObserver = new IntersectionObserver(function(entries) {
      varaLauncher.classList.toggle("is-in-hero", entries[0].isIntersecting);
    }, { threshold: 0.2 });
    heroVaraObserver.observe(heroSection);
  }
  document.addEventListener("keydown", function(event) {
    if (event.key !== "Escape") return;
    if (mob.classList.contains("open")) {
      event.preventDefault();
      setMobileMenuOpen(false);
      ham.focus();
      return;
    }
    if (articleDialog && articleDialog.open) {
      event.preventDefault();
      articleDialog.close();
      return;
    }
    if (!varaPanel.hidden) setVaraOpen(false, true);
  });
  varaForm.addEventListener("submit", function(event) {
    event.preventDefault();
    sendVaraMessage(varaInput.value);
  });
  varaSuggestions.forEach(function(suggestion) {
    suggestion.addEventListener("click", function() {
      sendVaraMessage(suggestion.getAttribute("data-prompt"));
    });
  });

  /* FAQ */
  document.querySelectorAll(".fq").forEach(function(q) {
    q.addEventListener("click", function() {
      var item = q.closest(".fi");
      var open = item.classList.contains("open");
      document.querySelectorAll(".fi").forEach(function(i) { i.classList.remove("open"); });
      if (!open) item.classList.add("open");
    });
  });

  /* FIELD NOTES */
  var articleDialog = document.getElementById("articleDialog");
  var articleMeta = document.getElementById("articleMeta");
  var articleTitle = document.getElementById("articleTitle");
  var articleLead = document.getElementById("articleLead");
  var articleBody = document.getElementById("articleBody");
  var articleData = [
    {
      title: "Web App vs Mobile App: Which Does Your Ghanaian Startup Actually Need?",
      meta: "STARTUPS · PRODUCT STRATEGY",
      lead: "The best first product is the one your customers can reach, understand, and return to.",
      sections: [
        {heading: "Start with the user's moment", text: "Write down what someone needs to do, where they will be, and how often they will do it. A product used occasionally through a shared link has different needs from a tool used every morning on the move."},
        {heading: "A web app is a practical first step", text: "A responsive web app opens from a link, works across devices, and can be updated without asking people to install a new version. It is often a good fit for booking, dashboards, marketplaces, and products still finding their audience."},
        {heading: "Choose mobile when the experience calls for it", text: "A mobile app can make sense when frequent use, push notifications, offline tasks, or deeper access to device features are central to the product. The install is worth asking for when it gives people a noticeably better experience."},
        {heading: "Prove one path before building two", text: "Map the smallest useful journey, show it to real users, and learn where they hesitate. Start with one well-made surface; add another when user feedback and product needs justify the extra cost and upkeep."}
      ]
    },
    {
      title: "Why Ghana's Public Sector Needs Custom Software",
      meta: "PUBLIC TECH · DIGITAL SERVICES",
      lead: "Good public software should fit the service and the people who rely on it—not force them into a generic workflow.",
      sections: [
        {heading: "Map the service before choosing a system", text: "Start with the real journey: who submits a request, who reviews it, what evidence is needed, and how someone checks progress. A clear map helps teams decide what to configure, what to integrate, and what actually needs custom development."},
        {heading: "Design for local operating conditions", text: "Staff may use different devices, networks, and levels of digital experience. Clear language, accessible screens, sensible mobile layouts, and graceful handling of interrupted connections make a service easier to use in practice."},
        {heading: "Make trust visible in the architecture", text: "Role-based access, careful data collection, useful audit trails, and secure integrations help protect records while making responsibilities clear. Security and privacy should be considered from the first design review, not added as a final checkbox."},
        {heading: "Plan for ownership after launch", text: "A successful system needs documentation, support, and a realistic handover plan. Agree on who maintains it, how changes are approved, and how data can be exported or connected to future services."}
      ]
    },
    {
      title: "5 Security Mistakes Businesses Make When Building Their First App",
      meta: "ENGINEERING · APPLICATION SECURITY",
      lead: "Security is a series of everyday engineering decisions. These five habits are easier to fix before launch.",
      sections: [
        {heading: "1. Trusting the browser to enforce rules", text: "Client-side checks improve usability, but they do not protect data. Validate requests and enforce permissions again on the server for every sensitive action."},
        {heading: "2. Putting secrets in the codebase", text: "API keys and database credentials do not belong in source files or frontend bundles. Keep secrets in the deployment environment, limit their access, and rotate them if they are exposed."},
        {heading: "3. Forgetting dependency maintenance", text: "Packages can introduce known vulnerabilities as they age. Keep an inventory of dependencies, review update notices, and include routine patching in the team's release process."},
        {heading: "4. Adding authorization at the last minute", text: "Decide early which roles can read, edit, approve, and export each kind of information. Test those boundaries with different accounts, especially around administrative actions."},
        {heading: "5. Never testing a recovery", text: "A backup is only useful if it can be restored. Practice recovery, protect access to backups, and decide how the team will notice and respond to unusual activity."}
      ]
    }
  ];
  if (articleDialog) {
    document.querySelectorAll(".article-open").forEach(function(button) {
      button.addEventListener("click", function() {
        var article = articleData[Number(button.getAttribute("data-article-index"))];
        if (!article) return;
        articleMeta.textContent = article.meta;
        articleTitle.textContent = article.title;
        articleLead.textContent = article.lead;
        while (articleBody.firstChild) articleBody.removeChild(articleBody.firstChild);
        article.sections.forEach(function(section) {
          var heading = document.createElement("h3");
          heading.textContent = section.heading;
          var paragraph = document.createElement("p");
          paragraph.textContent = section.text;
          articleBody.appendChild(heading);
          articleBody.appendChild(paragraph);
        });
        articleDialog.showModal();
      });
    });
    articleDialog.querySelector(".article-close").addEventListener("click", function() {
      articleDialog.close();
    });
    articleDialog.addEventListener("click", function(event) {
      if (event.target === articleDialog) articleDialog.close();
    });
    var articleCta = document.getElementById("articleCta");
    if (articleCta) {
      articleCta.addEventListener("click", function() {
        articleDialog.close();
      });
    }
  }

  /* FORM SUBMIT */
  var contactForm = document.querySelector(".con-form form");
  if (contactForm) contactForm.addEventListener("submit", async function(e) {
    e.preventDefault();
    const form = e.target;
    const submitBtn = document.getElementById("subBtn");
    const originalText = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="loader" style="margin-right:8px;width:16px;height:16px;border:2px solid #fff;border-top:2px solid #3498db;border-radius:50%;display:inline-block;animation:spin 1s linear infinite;"></span>Sending...';
    const formData = new FormData(form);
    const data = {};
    formData.forEach((value, key) => { data[key] = value; });
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      const text = await response.text();
      if (response.ok) {
        alert(text + "\n\nFrank and the Softvara team will respond within 4 business hours.\n\nFaster response: WhatsApp +233 54 532 6363");
        form.reset();
      } else {
        alert("Failed to send message: " + text);
      }
    } catch (err) {
      alert("Network error. Please try again later.");
    }
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalText;
  });

  /* STAT COUNTERS */
  var counted = false;
  function countStats() {
    if (counted) return;
    var els = document.querySelectorAll(".sn[data-target]");
    if (!els.length) return;
    if (els[0].getBoundingClientRect().top > window.innerHeight) return;
    counted = true;
    els.forEach(function(el) {
      var target = parseInt(el.getAttribute("data-target"));
      var suffix = el.querySelector("span") ? el.querySelector("span").outerHTML : "";
      var n = 0;
      var step = Math.max(1, Math.ceil(target / 40));
      var iv = setInterval(function() {
        n = Math.min(n + step, target);
        el.innerHTML = n + suffix;
        if (n >= target) clearInterval(iv);
      }, 30);
    });
  }
  window.addEventListener("scroll", countStats);
  countStats();

  /* TECH BARS */
  var barsAnimated = false;
  function animateBars() {
    if (barsAnimated) return;
    var bars = document.querySelectorAll(".tb-fill[data-w]");
    if (!bars.length) return;
    if (bars[0].getBoundingClientRect().top > window.innerHeight) return;
    barsAnimated = true;
    bars.forEach(function(b) { b.style.width = b.getAttribute("data-w") + "%"; });
  }
  window.addEventListener("scroll", animateBars);

  /* SECTION ARRIVALS */
  var sectionObserver = new IntersectionObserver(function(entries, observer) {
    entries.forEach(function(entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-revealed");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.14, rootMargin: "0px 0px -6% 0px" });
  document.querySelectorAll(".section[id]").forEach(function(section) {
    sectionObserver.observe(section);
  });

  /* FADE IN */
  var obs = new IntersectionObserver(function(entries) {
    entries.forEach(function(e) {
      if (e.isIntersecting) {
        e.target.style.opacity = "1";
        e.target.style.transform = "translateY(0)";
        if (e.target.classList.contains("tc")) e.target.classList.add("is-visible");
      }
    });
  }, { threshold: 0.08 });
  document.querySelectorAll(".svc-card,.secc,.pc,.t-card,.wp,.tc,.bc,.pr-card,.lp,.case-story,.tech-cat").forEach(function(el) {
    el.style.opacity = "0";
    el.style.transform = "translateY(24px)";
    el.style.transition = "opacity 0.6s ease, transform 0.6s ease";
    obs.observe(el);
  });

})();
