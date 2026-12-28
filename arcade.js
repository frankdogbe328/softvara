(function () {
  "use strict";

  var STORAGE_KEY = "softvara.arcade.guest.v1";
  var gameDetails = {
    "elephant-run": {
      title: "Elephant Run",
      category: "SIGNATURE ARCADE RUN",
      description: "Stay light on your feet. Help Vara leap over the rush and collect the golden coins.",
      tip: "Space, ↑, W, tap, or press Jump to hop. Jump again after landing; one leap at a time.",
      label: "Distance + coins"
    },
    "memory-match": {
      title: "Memory Match",
      category: "A LITTLE PUZZLE BREAK",
      description: "Find every matching pair, keep an eye on the clock, and earn stars for a sharp round.",
      tip: "Flip two cards at a time. Choose one of four difficulties, then try a timed challenge when you are ready.",
      label: "Round score"
    },
    "2048": {
      title: "2048",
      category: "SLIDE · MERGE · REPEAT",
      description: "Slide equal tiles together, keep a little room to move, and build your biggest number.",
      tip: "Use arrow keys or swipe on the board. Undo takes back your last move.",
      label: "Puzzle score"
    }
  };
  var challenges = [
    { id: "runner-distance", game: "elephant-run", title: "Take Vara for a 700 m run.", description: "Help Vara cover 700 metres in a single run. Coins make the journey sweeter.", target: 700, unit: "m", action: "Run with Vara" },
    { id: "memory-round", game: "memory-match", title: "Find every matching pair.", description: "Choose any difficulty and turn every card into a match.", target: 1, unit: "win", action: "Play Memory Match" },
    { id: "merge-tile", game: "2048", title: "Build a 128 tile.", description: "Merge your way to a tile worth 128 in one puzzle.", target: 128, unit: "tile", action: "Play 2048" }
  ];
  var achievements = [
    { id: "first-round", name: "First Steps", detail: "Finish a round", icon: "✦" },
    { id: "runner-distance", name: "Long Haul", detail: "Run 500 metres", icon: "↗" },
    { id: "runner-coins", name: "Coin Scout", detail: "Collect 5 coins", icon: "S" },
    { id: "memory-master", name: "Mind Reader", detail: "Match every pair", icon: "⌘" },
    { id: "big-merge", name: "Big Thinker", detail: "Make a 512 tile", icon: "512" }
  ];

  function emptyProfile() {
    return {
      xp: 0,
      gamesPlayed: 0,
      badges: [],
      games: {},
      challenge: { date: "", id: "", progress: 0, completed: false }
    };
  }

  function loadProfile() {
    var raw;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      console.warn("Arcade progress storage is unavailable.", error);
      return emptyProfile();
    }
    if (!raw) return emptyProfile();
    try {
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") throw new Error("Stored arcade progress is invalid.");
      var profile = emptyProfile();
      profile.xp = Number.isFinite(parsed.xp) && parsed.xp > 0 ? Math.floor(parsed.xp) : 0;
      profile.gamesPlayed = Number.isFinite(parsed.gamesPlayed) && parsed.gamesPlayed > 0 ? Math.floor(parsed.gamesPlayed) : 0;
      profile.badges = Array.isArray(parsed.badges) ? parsed.badges.filter(function (id) {
        return achievements.some(function (badge) { return badge.id === id; });
      }) : [];
      profile.games = parsed.games && typeof parsed.games === "object" && !Array.isArray(parsed.games) ? parsed.games : {};
      profile.challenge = parsed.challenge && typeof parsed.challenge === "object" ? parsed.challenge : profile.challenge;
      return profile;
    } catch (error) {
      console.warn("Arcade progress could not be read; starting a fresh guest profile.", error);
      return emptyProfile();
    }
  }

  var profile = loadProfile();
  var activeGameCleanup = null;
  var activeGameId = "";
  var toastTimer = 0;
  var toast = document.getElementById("arcade-toast");
  var toastMessage = document.getElementById("arcade-toast-message");
  var homeView = document.getElementById("arcade-home");
  var gameView = document.getElementById("game-screen");
  var playArea = document.getElementById("game-play-area");
  var gameTitle = document.getElementById("game-title");
  var gameEyebrow = document.getElementById("game-eyebrow");
  var gameDescription = document.getElementById("game-description");
  var gameTip = document.getElementById("game-tip");
  var toolbar = document.getElementById("game-toolbar");
  var sessionBest = document.getElementById("session-best");
  var musicEnabled = false;
  var effectsEnabled = true;
  var audioContext = null;
  var musicTimer = 0;
  var musicNote = 0;

  function persist() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      return true;
    } catch (error) {
      console.warn("Arcade progress could not be saved.", error);
      showToast("Vara can’t save this score on this device right now.");
      return false;
    }
  }

  function showToast(message) {
    toastMessage.textContent = message;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.hidden = true; }, 3500);
  }

  function gameProgress(id) {
    var saved = profile.games[id];
    return saved && typeof saved === "object" ? saved : { best: 0, rounds: 0 };
  }

  function activeChallenge() {
    var day = new Date().toISOString().slice(0, 10);
    var dayNumber = Math.floor(Date.parse(day + "T00:00:00Z") / 86400000);
    var challenge = challenges[((dayNumber % challenges.length) + challenges.length) % challenges.length];
    if (!profile.challenge || profile.challenge.date !== day || profile.challenge.id !== challenge.id) {
      profile.challenge = { date: day, id: challenge.id, progress: 0, completed: false };
      persist();
    }
    return challenge;
  }

  function updateChallenge(gameId, value) {
    var challenge = activeChallenge();
    if (challenge.game !== gameId || profile.challenge.completed) return;
    profile.challenge.progress = Math.max(profile.challenge.progress, Math.floor(value));
    if (profile.challenge.progress >= challenge.target) {
      profile.challenge.progress = challenge.target;
      profile.challenge.completed = true;
      profile.xp += 30;
      showToast("Daily challenge complete! Vara found you 30 bonus XP.");
    }
    persist();
    renderProfile();
  }

  function unlockBadge(id) {
    if (!profile.badges.includes(id)) {
      profile.badges.push(id);
      var badge = achievements.find(function (item) { return item.id === id; });
      persist();
      renderProfile();
      showToast("New badge unlocked: " + (badge ? badge.name : "Arcade star") + "!");
    }
  }

  function recordRound(gameId, score, metadata) {
    var saved = gameProgress(gameId);
    var safeScore = Math.max(0, Math.floor(score));
    saved.best = Math.max(saved.best || 0, safeScore);
    saved.rounds = (saved.rounds || 0) + 1;
    profile.games[gameId] = saved;
    profile.gamesPlayed += 1;
    var xpGained = Math.max(10, Math.min(60, 12 + Math.floor(safeScore / 80)));
    profile.xp += xpGained;
    unlockBadge("first-round");
    if (gameId === "elephant-run" && metadata.distance >= 500) unlockBadge("runner-distance");
    if (gameId === "elephant-run" && metadata.coins >= 5) unlockBadge("runner-coins");
    if (gameId === "memory-match" && metadata.won) unlockBadge("memory-master");
    if (gameId === "2048" && metadata.maxTile >= 512) unlockBadge("big-merge");
    persist();
    renderProfile();
    renderHighScores();
    renderGameBests();
    showToast("Round saved. Vara says: nice work! +" + xpGained + " XP");
    return xpGained;
  }

  function renderProfile() {
    activeChallenge();
    var level = Math.floor(profile.xp / 100) + 1;
    var xpInLevel = profile.xp % 100;
    document.getElementById("player-level").textContent = String(level).padStart(2, "0");
    document.getElementById("player-xp-label").textContent = xpInLevel + " / 100 XP";
    document.getElementById("player-xp-progress").style.width = xpInLevel + "%";
    document.getElementById("player-games-played").textContent = String(profile.gamesPlayed);
    document.getElementById("player-badge-count").textContent = String(profile.badges.length);

    var challenge = activeChallenge();
    var saved = profile.challenge;
    document.getElementById("challenge-date").textContent = new Date(challenge.date || new Date().toISOString()).toLocaleDateString(undefined, { month: "short", day: "numeric" }).toUpperCase();
    document.getElementById("daily-challenge-title").textContent = saved.completed ? "You did it. Nicely played." : challenge.title;
    document.getElementById("daily-challenge-description").textContent = saved.completed ? "Today's challenge is complete. Come back tomorrow for a fresh little quest." : challenge.description;
    document.getElementById("challenge-progress-label").textContent = saved.completed ? "CHALLENGE COMPLETE" : "YOUR PROGRESS";
    document.getElementById("challenge-progress-value").textContent = Math.min(saved.progress, challenge.target) + " / " + challenge.target + (challenge.unit === "win" ? "" : " " + challenge.unit);
    document.getElementById("challenge-progress-fill").style.width = Math.min(100, saved.progress / challenge.target * 100) + "%";
    var challengeLink = document.getElementById("challenge-play-link");
    challengeLink.href = "#game/" + challenge.game;
    challengeLink.innerHTML = (saved.completed ? "Come back tomorrow" : challenge.action) + ' <span aria-hidden="true">↗</span>';
    challengeLink.classList.toggle("is-complete", saved.completed);

    document.getElementById("achievement-count").textContent = profile.badges.length + " / " + achievements.length;
    document.getElementById("achievement-list").innerHTML = achievements.map(function (badge) {
      var unlocked = profile.badges.includes(badge.id);
      return '<div class="achievement-badge' + (unlocked ? " is-unlocked" : "") + '" title="' + badge.name + ": " + badge.detail + '"><span class="badge-icon" aria-hidden="true">' + badge.icon + '</span><strong>' + badge.name + '</strong><small>' + (unlocked ? "UNLOCKED" : badge.detail) + '</small></div>';
    }).join("");
  }

  function renderHighScores() {
    var rows = Object.keys(gameDetails).map(function (id) {
      return { id: id, title: gameDetails[id].title, best: gameProgress(id).best || 0, label: gameDetails[id].label };
    }).sort(function (a, b) { return b.best - a.best; });
    document.getElementById("score-list").innerHTML = rows.map(function (row, index) {
      return '<div class="score-row"><span class="score-rank">0' + (index + 1) + '</span><span class="score-game"><strong>' + row.title + '</strong><small>' + row.label + '</small></span><strong class="score-value">' + row.best.toLocaleString() + '</strong></div>';
    }).join("");
  }

  function renderGameBests() {
    document.querySelectorAll("[data-best-for]").forEach(function (element) {
      var value = gameProgress(element.getAttribute("data-best-for")).best || 0;
      element.textContent = value.toLocaleString();
    });
    if (activeGameId) sessionBest.textContent = (gameProgress(activeGameId).best || 0).toLocaleString();
  }

  function gameTemplate(id) {
    if (id === "elephant-run") return '<div class="play-shell"><div class="runner-stage"><canvas class="runner-canvas" id="runner-canvas" width="960" height="330" tabindex="0" role="img" aria-label="Elephant Run game. Jump over obstacles and collect coins."></canvas><div class="runner-hud"><div class="runner-hud-stat"><span>DISTANCE</span><strong id="runner-distance">0 m</strong></div><div class="runner-hud-stat"><span>COINS</span><strong id="runner-coins">0</strong></div><div class="runner-hud-stat"><span>SCORE</span><strong id="runner-score">0</strong></div></div><div class="runner-overlay" id="runner-overlay"><div class="runner-message" id="runner-message"></div></div></div><div class="runner-controls"><p>SPACE · ↑ · W · TAP TO JUMP</p><div class="runner-control-buttons"><button type="button" id="runner-music" aria-pressed="false">♫ Music off</button><button type="button" id="runner-effects" aria-pressed="true">♪ Sound on</button><button type="button" id="runner-pause">Ⅱ Pause</button><button type="button" id="runner-restart">↻ Restart</button></div></div></div>';
    if (id === "memory-match") return '<div class="memory-play-shell"><div class="memory-status"><div><span>MOVES</span><strong id="memory-moves">0</strong></div><div><span>TIME</span><strong id="memory-time">00:00</strong></div><div><span>PAIRS</span><strong id="memory-pairs">0 / 8</strong></div><div><span>ROUND SCORE</span><strong id="memory-score">0</strong></div></div><div class="memory-board" id="memory-board" role="group" aria-label="Memory Match cards"></div><div class="memory-result-banner" id="memory-result" aria-live="polite"></div></div>';
    return '<div class="grid2048-shell"><div class="grid2048-top"><div class="grid2048-score"><div class="grid2048-score-box"><span>SCORE</span><strong id="merge-score">0</strong></div><div class="grid2048-score-box"><span>BEST</span><strong id="merge-best">0</strong></div></div><button type="button" id="merge-restart">↻ New game</button></div><div class="grid2048-board" id="merge-board" role="grid" aria-label="2048 puzzle board"></div><div class="grid2048-tools"><p>Swipe or use your arrow keys.</p><div><button type="button" id="merge-undo">↶ Undo</button></div></div><div class="grid2048-overlay" id="merge-overlay" hidden><div id="merge-overlay-content"></div></div></div>';
  }

  function gameToolbar(id) {
    if (id === "memory-match") return '<div class="game-toolbar-group"><span class="game-toolbar-label">CHOOSE A LEVEL</span><label class="sr-only" for="memory-difficulty">Memory Match difficulty</label><select id="memory-difficulty"><option value="easy">Easy · 12 cards</option><option value="medium" selected>Medium · 16 cards</option><option value="hard">Hard · 20 cards</option><option value="expert">Expert · 24 cards</option></select><button type="button" id="memory-challenge" aria-pressed="false">◷ Timed challenge</button></div><div class="game-toolbar-group"><button type="button" id="memory-shuffle">⤨ Shuffle</button><button type="button" id="memory-restart">↻ Restart</button><button type="button" id="memory-music" aria-pressed="false">♫ Music off</button><button type="button" id="memory-sound" aria-pressed="true">♪ Sound on</button></div>';
    if (id === "2048") return '<div class="game-toolbar-group"><span class="game-toolbar-label">ONE UNDO AVAILABLE PER MOVE</span></div><div class="game-toolbar-group"><button type="button" id="merge-toolbar-restart">↻ New game</button></div>';
    return '<div class="game-toolbar-group"><span class="game-toolbar-label">JUMP OVER OBSTACLES · COLLECT THE GLOWING COINS</span></div><div class="game-toolbar-group"><span class="game-toolbar-label">SPEED PICKS UP AS YOU RUN</span></div>';
  }

  function renderGame(id) {
    if (!gameDetails[id]) {
      returnHome(false);
      return;
    }
    if (activeGameCleanup) {
      activeGameCleanup();
      activeGameCleanup = null;
    }
    stopMusic();
    activeGameId = id;
    document.title = gameDetails[id].title + " | Vara Arcade";
    homeView.hidden = true;
    gameView.hidden = false;
    gameTitle.textContent = gameDetails[id].title;
    gameEyebrow.textContent = gameDetails[id].category;
    gameDescription.textContent = gameDetails[id].description;
    gameTip.textContent = gameDetails[id].tip;
    sessionBest.textContent = (gameProgress(id).best || 0).toLocaleString();
    toolbar.innerHTML = gameToolbar(id);
    playArea.innerHTML = gameTemplate(id);
    if (id === "elephant-run") activeGameCleanup = mountRunner();
    if (id === "memory-match") activeGameCleanup = mountMemory();
    if (id === "2048") activeGameCleanup = mount2048();
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function returnHome(updateHistory) {
    if (activeGameCleanup) {
      activeGameCleanup();
      activeGameCleanup = null;
    }
    stopMusic();
    activeGameId = "";
    homeView.hidden = false;
    gameView.hidden = true;
    document.title = "Vara Arcade | Run. Match. Merge.";
    if (updateHistory) window.history.replaceState({}, "", "arcade.html#game-library");
    window.scrollTo({ top: 0, behavior: "smooth" });
    renderProfile();
    renderHighScores();
    renderGameBests();
  }

  function routeFromHash() {
    var match = /^#game\/(elephant-run|memory-match|2048)$/.exec(window.location.hash);
    if (match) renderGame(match[1]);
    else if (!gameView.hidden) returnHome(false);
  }

  document.getElementById("arcade-app").addEventListener("click", function (event) {
    var launch = event.target.closest("[data-launch-game]");
    if (launch) {
      event.preventDefault();
      var gameId = launch.getAttribute("data-launch-game");
      window.history.pushState({ arcadeGame: gameId }, "", "#game/" + gameId);
      renderGame(gameId);
    }
  });
  window.addEventListener("popstate", routeFromHash);
  window.addEventListener("hashchange", routeFromHash);
  document.getElementById("back-to-arcade").addEventListener("click", function () { returnHome(true); });
  document.getElementById("game-home-bottom").addEventListener("click", function () { returnHome(true); });

  var menuToggle = document.getElementById("arcade-menu-toggle");
  var mobileMenu = document.getElementById("arcade-mobile-menu");
  function setMenuOpen(open) {
    mobileMenu.classList.toggle("open", open);
    menuToggle.classList.toggle("active", open);
    menuToggle.setAttribute("aria-expanded", String(open));
    mobileMenu.setAttribute("aria-hidden", String(!open));
    document.body.classList.toggle("menu-open", open);
  }
  menuToggle.addEventListener("click", function () { setMenuOpen(!mobileMenu.classList.contains("open")); });
  mobileMenu.querySelectorAll("a").forEach(function (link) {
    link.addEventListener("click", function () { setMenuOpen(false); });
  });

  document.addEventListener("click", function (event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var link = event.target.closest ? event.target.closest("a[href]") : null;
    if (!link || link.target && link.target !== "_self" || link.hasAttribute("download")) return;
    var destination = new URL(link.href, window.location.href);
    if (destination.origin !== window.location.origin || destination.pathname === window.location.pathname || !preloader) return;
    event.preventDefault();
    preloader.classList.remove("done");
    window.setTimeout(function () { window.location.assign(destination.href); }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 140);
  });

  var preloader = document.getElementById("preloader");
  var loaderDismissalScheduled = false;
  function dismissLoader() {
    if (loaderDismissalScheduled) return;
    loaderDismissalScheduled = true;
    var wait = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 420;
    window.setTimeout(function () { preloader.classList.add("done"); }, wait);
  }
  if (document.readyState === "complete") dismissLoader();
  else window.addEventListener("load", dismissLoader, { once: true });
  window.setTimeout(dismissLoader, 1400);

  var filters = Array.prototype.slice.call(document.querySelectorAll("[data-category]"));
  var searchInput = document.getElementById("game-search");
  var selectedCategory = "all";
  function filterGames() {
    var term = searchInput.value.trim().toLowerCase();
    var visibleCount = 0;
    document.querySelectorAll("[data-game-card]").forEach(function (card) {
      var matchesCategory = selectedCategory === "all" || card.getAttribute("data-category") === selectedCategory;
      var matchesSearch = !term || card.getAttribute("data-search").indexOf(term) !== -1;
      card.hidden = !(matchesCategory && matchesSearch);
      if (!card.hidden) visibleCount += 1;
    });
    document.getElementById("library-count").textContent = String(visibleCount).padStart(2, "0") + " GAMES READY";
    document.getElementById("no-games-found").hidden = visibleCount !== 0;
  }
  filters.forEach(function (filter) {
    filter.addEventListener("click", function () {
      selectedCategory = filter.getAttribute("data-category");
      filters.forEach(function (button) {
        var active = button === filter;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      });
      filterGames();
    });
  });
  searchInput.addEventListener("input", filterGames);

  function audio() {
    if (audioContext) return audioContext;
    var AudioConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioConstructor) return null;
    audioContext = new AudioConstructor();
    if (audioContext.state === "suspended") audioContext.resume();
    return audioContext;
  }

  function tone(frequency, duration, type, volume, isMusic) {
    if (!effectsEnabled && !isMusic) return;
    var context = audio();
    if (!context) return;
    var oscillator = context.createOscillator();
    var gain = context.createGain();
    var now = context.currentTime;
    oscillator.type = type || "sine";
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(volume || 0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  function startMusic() {
    if (!musicEnabled || musicTimer) return;
    var context = audio();
    if (!context) return;
    var notes = [392, 494, 587, 494, 440, 587, 659, 587];
    musicTimer = window.setInterval(function () {
      var note = notes[musicNote % notes.length];
      musicNote += 1;
      tone(note, 0.19, "sine", 0.018, true);
    }, 330);
  }

  function stopMusic() {
    window.clearInterval(musicTimer);
    musicTimer = 0;
  }

  function updateAudioButtons() {
    var music = document.getElementById("runner-music");
    var effects = document.getElementById("runner-effects");
    if (music) {
      music.textContent = musicEnabled ? "♫ Music on" : "♫ Music off";
      music.classList.toggle("is-on", musicEnabled);
      music.setAttribute("aria-pressed", String(musicEnabled));
    }
    if (effects) {
      effects.textContent = effectsEnabled ? "♪ Sound on" : "♪ Sound off";
      effects.classList.toggle("is-on", effectsEnabled);
      effects.setAttribute("aria-pressed", String(effectsEnabled));
    }
  }

  function mountRunner() {
    var canvas = document.getElementById("runner-canvas");
    var context = canvas.getContext("2d");
    var overlay = document.getElementById("runner-overlay");
    var message = document.getElementById("runner-message");
    var distanceLabel = document.getElementById("runner-distance");
    var coinLabel = document.getElementById("runner-coins");
    var scoreLabel = document.getElementById("runner-score");
    var mascot = new Image();
    mascot.src = "Golden-Eared%20Elephant%20Mascot.png";
    var width = 960;
    var height = 330;
    var ground = 254;
    var player = { x: 116, y: ground - 58, size: 58, velocity: 0, jumping: false };
    var obstacles = [];
    var coins = [];
    var distance = 0;
    var coinCount = 0;
    var spawnClock = 0;
    var animationFrame = 0;
    var lastTime = 0;
    var mode = "ready";
    var savedRound = false;
    var cleaned = false;
    var runClock = 0;
    var dust = [];

    function resize() {
      var ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    }

    function draw() {
      context.clearRect(0, 0, width, height);
      var sky = context.createLinearGradient(0, 0, 0, ground);
      sky.addColorStop(0, "#b99b72");
      sky.addColorStop(0.62, "#d5bd91");
      sky.addColorStop(1, "#e1c894");
      context.fillStyle = sky;
      context.fillRect(0, 0, width, height);

      var sunGlow = context.createRadialGradient(795, 71, 12, 795, 71, 112);
      sunGlow.addColorStop(0, "rgba(255,231,173,.38)");
      sunGlow.addColorStop(1, "rgba(255,231,173,0)");
      context.fillStyle = sunGlow;
      context.fillRect(680, 0, 230, 190);
      context.fillStyle = "#f2dba8";
      context.beginPath();
      context.arc(795, 71, 27, 0, Math.PI * 2);
      context.fill();
      drawCloud(220 - (distance * 0.08 % 1080), 79, 0.78);
      drawCloud(575 - (distance * 0.05 % 1080), 119, 0.55);
      drawHillLayer(distance * 0.12, 216, 44, "#a18a68");
      drawHillLayer(distance * 0.24, 236, 27, "#798061");
      drawTreeLine(distance * 0.42);

      context.fillStyle = "#806344";
      context.fillRect(0, ground, width, height - ground);
      context.fillStyle = "#6c5035";
      context.beginPath();
      context.moveTo(0, ground + 8);
      context.lineTo(width, ground + 2);
      context.lineTo(width, height);
      context.lineTo(0, height);
      context.closePath();
      context.fill();
      context.fillStyle = "rgba(239,216,169,.36)";
      context.fillRect(0, ground, width, 2);

      for (var stone = 0; stone < 25; stone++) {
        var stoneX = ((stone * 97 - distance * 7 + width * 2) % width);
        var stoneY = ground + 20 + (stone * 19 % 52);
        context.fillStyle = stone % 3 ? "rgba(216,190,149,.32)" : "rgba(49,36,25,.22)";
        context.beginPath();
        context.ellipse(stoneX, stoneY, 2 + stone % 3, 1.2, 0, 0, Math.PI * 2);
        context.fill();
      }
      for (var stripe = -24; stripe < width + 48; stripe += 74) {
        var shift = distance * 8 % 74;
        context.fillStyle = "rgba(224,197,151,.3)";
        context.fillRect(stripe - shift, ground + 35, 25, 2);
      }
      for (var grass = -16; grass < width + 20; grass += 52) {
        drawGrass(grass - (distance * 8 % 52), ground + 2, grass % 3 === 0 ? 1 : 0.7);
      }

      var lift = Math.max(0, ground - (player.y + player.size));
      context.fillStyle = "rgba(36,24,16," + Math.max(0.06, 0.2 - lift / 950) + ")";
      context.beginPath();
      context.ellipse(player.x + 31, ground + 2, Math.max(13, 29 - lift * 0.12), Math.max(2, 5 - lift * 0.025), 0, 0, Math.PI * 2);
      context.fill();

      dust.forEach(function (particle) {
        context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
        context.fillStyle = "#ddc49e";
        context.beginPath();
        context.ellipse(particle.x, particle.y, particle.size, particle.size * 0.58, 0, 0, Math.PI * 2);
        context.fill();
      });
      context.globalAlpha = 1;

      obstacles.forEach(drawObstacle);
      coins.forEach(drawCoin);

      var runBounce = mode === "running" && !player.jumping ? Math.sin(runClock * 17) * 1.2 : 0;
      var lean = player.jumping ? Math.max(-0.1, Math.min(0.08, player.velocity / 6000)) : Math.sin(runClock * 17) * 0.012;
      context.save();
      context.translate(player.x + player.size / 2, player.y + player.size / 2 + runBounce);
      context.rotate(lean);
      if (mascot.complete && mascot.naturalWidth) {
        context.globalCompositeOperation = "screen";
        context.drawImage(mascot, -player.size / 2, -player.size / 2, player.size, player.size);
        context.globalCompositeOperation = "source-over";
      } else {
        drawFallbackElephant(-player.size / 2, -player.size / 2);
      }
      context.restore();
    }

    function drawCloud(x, y, scale) {
      context.fillStyle = "rgba(250,241,220,.28)";
      context.beginPath();
      context.arc(x, y, 13 * scale, 0, Math.PI * 2);
      context.arc(x + 16 * scale, y - 6 * scale, 18 * scale, 0, Math.PI * 2);
      context.arc(x + 36 * scale, y, 12 * scale, 0, Math.PI * 2);
      context.fill();
      context.fillRect(x - 1, y - 1, 38 * scale, 12 * scale);
    }

    function drawHillLayer(offset, baseline, rise, color) {
      var shift = offset % 300;
      context.fillStyle = color;
      context.beginPath();
      context.moveTo(-300, baseline);
      for (var index = -1; index < 5; index++) {
        var x = index * 300 - shift;
        context.quadraticCurveTo(x + 120, baseline - rise, x + 300, baseline + (index % 2 ? -4 : 5));
      }
      context.lineTo(width, ground);
      context.lineTo(0, ground);
      context.closePath();
      context.fill();
    }

    function drawTreeLine(offset) {
      for (var index = -1; index < 7; index++) {
        var x = index * 190 - (offset % 190);
        var scale = 0.58 + (index + 2) % 3 * 0.11;
        var base = 239 + (index % 2) * 4;
        context.fillStyle = "rgba(51,54,39,.18)";
        context.beginPath();
        context.ellipse(x + 30 * scale, base + 1, 36 * scale, 5 * scale, 0, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = "#66563d";
        context.beginPath();
        context.moveTo(x + 24 * scale, base);
        context.lineTo(x + 28 * scale, base - 57 * scale);
        context.lineTo(x + 37 * scale, base - 57 * scale);
        context.lineTo(x + 40 * scale, base);
        context.closePath();
        context.fill();
        context.fillStyle = index % 2 ? "#586348" : "#66704e";
        context.beginPath();
        context.ellipse(x + 15 * scale, base - 54 * scale, 22 * scale, 19 * scale, -0.25, 0, Math.PI * 2);
        context.ellipse(x + 39 * scale, base - 65 * scale, 27 * scale, 23 * scale, 0.12, 0, Math.PI * 2);
        context.ellipse(x + 60 * scale, base - 49 * scale, 20 * scale, 17 * scale, 0.3, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = "rgba(195,184,137,.18)";
        context.beginPath();
        context.ellipse(x + 31 * scale, base - 70 * scale, 12 * scale, 6 * scale, -0.3, 0, Math.PI * 2);
        context.fill();
      }
    }

    function drawGrass(x, y, scale) {
      context.strokeStyle = "rgba(208,184,131,.53)";
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x - 3 * scale, y - 5 * scale);
      context.moveTo(x, y);
      context.lineTo(x + 1 * scale, y - 7 * scale);
      context.moveTo(x, y);
      context.lineTo(x + 4 * scale, y - 4 * scale);
      context.stroke();
    }

    function drawObstacle(obstacle) {
      var top = ground - obstacle.height;
      context.fillStyle = "rgba(36,24,16,.25)";
      context.beginPath();
      context.ellipse(obstacle.x + obstacle.width / 2, ground + 1, obstacle.width * 0.58, 4, 0, 0, Math.PI * 2);
      context.fill();
      if (obstacle.kind === "log") {
        var bark = context.createLinearGradient(0, top, 0, ground);
        bark.addColorStop(0, "#98734a");
        bark.addColorStop(0.35, "#68472e");
        bark.addColorStop(1, "#38291d");
        context.fillStyle = bark;
        context.beginPath();
        context.moveTo(obstacle.x + 4, top + 3);
        context.quadraticCurveTo(obstacle.x + obstacle.width / 2, top - 2, obstacle.x + obstacle.width - 2, top + 5);
        context.lineTo(obstacle.x + obstacle.width - 1, ground - 3);
        context.quadraticCurveTo(obstacle.x + obstacle.width / 2, ground + 2, obstacle.x + 2, ground - 2);
        context.closePath();
        context.fill();
        context.strokeStyle = "rgba(225,190,137,.4)";
        context.lineWidth = 1;
        for (var groove = 0; groove < 3; groove++) {
          var grooveX = obstacle.x + 8 + groove * (obstacle.width - 16) / 3;
          context.beginPath();
          context.moveTo(grooveX, top + 7);
          context.quadraticCurveTo(grooveX - 3, top + obstacle.height / 2, grooveX + 1, ground - 5);
          context.stroke();
        }
        context.fillStyle = "#c09a68";
        context.beginPath();
        context.ellipse(obstacle.x + obstacle.width - 3, top + obstacle.height / 2, 4, obstacle.height * 0.34, 0, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = "#755334";
        context.beginPath();
        context.ellipse(obstacle.x + obstacle.width - 3, top + obstacle.height / 2, 2, obstacle.height * 0.22, 0, 0, Math.PI * 2);
        context.stroke();
        return;
      }
      var rock = context.createLinearGradient(obstacle.x, top, obstacle.x + obstacle.width, ground);
      rock.addColorStop(0, "#b39b79");
      rock.addColorStop(0.48, "#77664f");
      rock.addColorStop(1, "#4b3d2e");
      context.fillStyle = rock;
      context.beginPath();
      context.moveTo(obstacle.x + 1, ground - 4);
      context.lineTo(obstacle.x + 4, top + obstacle.height * 0.38);
      context.lineTo(obstacle.x + obstacle.width * 0.27, top + 3);
      context.lineTo(obstacle.x + obstacle.width * 0.71, top + 1);
      context.lineTo(obstacle.x + obstacle.width - 2, top + obstacle.height * 0.42);
      context.lineTo(obstacle.x + obstacle.width - 1, ground - 3);
      context.closePath();
      context.fill();
      context.strokeStyle = "rgba(235,218,184,.28)";
      context.beginPath();
      context.moveTo(obstacle.x + obstacle.width * 0.26, top + obstacle.height * 0.38);
      context.lineTo(obstacle.x + obstacle.width * 0.47, top + obstacle.height * 0.55);
      context.lineTo(obstacle.x + obstacle.width * 0.39, ground - 6);
      context.stroke();
    }

    function drawCoin(coin) {
      var depth = Math.max(0.18, Math.abs(Math.cos(coin.phase)));
      context.fillStyle = "rgba(40,27,15,.24)";
      context.beginPath();
      context.ellipse(coin.x, coin.y + 15, 9, 2, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#805528";
      context.beginPath();
      context.ellipse(coin.x, coin.y, 8 * depth, 11, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#d39a43";
      context.beginPath();
      context.ellipse(coin.x, coin.y - 1, 6.3 * depth, 9, 0, 0, Math.PI * 2);
      context.fill();
      if (depth > 0.52) {
        context.fillStyle = "#65431f";
        context.font = "bold 9px Georgia";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText("S", coin.x, coin.y);
      }
      context.strokeStyle = "rgba(255,232,171,.75)";
      context.lineWidth = 1;
      context.beginPath();
      context.ellipse(coin.x, coin.y - 1, 4.5 * depth, 7, 0, -Math.PI * 0.75, -Math.PI * 0.2);
      context.stroke();
    }

    function spawnDust(x, y, amount) {
      for (var index = 0; index < amount; index++) {
        var life = 0.24 + Math.random() * 0.2;
        dust.push({
          x: x + (Math.random() - 0.5) * 18,
          y: y - Math.random() * 4,
          velocityX: (Math.random() - 0.5) * 85,
          velocityY: -20 - Math.random() * 55,
          size: 2 + Math.random() * 3,
          life: life,
          maxLife: life
        });
      }
    }

    function drawFallbackElephant(x, y) {
      context.fillStyle = "#281b11";
      context.beginPath(); context.ellipse(x + 31, y + 36, 28, 22, 0, 0, Math.PI * 2); context.fill();
      context.beginPath(); context.arc(x + 24, y + 27, 17, 0, Math.PI * 2); context.fill();
      context.fillStyle = "#d39a43";
      context.beginPath(); context.arc(x + 12, y + 28, 9, 0, Math.PI * 2); context.arc(x + 34, y + 28, 9, 0, Math.PI * 2); context.fill();
      context.strokeStyle = "#281b11"; context.lineWidth = 9; context.lineCap = "round";
      context.beginPath(); context.moveTo(x + 45, y + 31); context.quadraticCurveTo(x + 50, y + 55, x + 39, y + 54); context.stroke();
    }

    function updateHud() {
      var score = Math.floor(distance) + coinCount * 25;
      distanceLabel.textContent = Math.floor(distance) + " m";
      coinLabel.textContent = String(coinCount);
      scoreLabel.textContent = score.toLocaleString();
    }

    function showRunnerMessage(kind) {
      overlay.hidden = false;
      var title = kind === "over" ? "That was a good run." : kind === "paused" ? "Catch your breath." : "Ready, Vara?";
      var copy = kind === "over"
        ? "You covered " + Math.floor(distance) + " m and found " + coinCount + " golden coins. Vara is already warming up."
        : kind === "paused"
          ? "Your run is waiting right here. Take your time."
          : "Jump over the blocks and pick up the golden coins. The farther you go, the faster it gets.";
      var button = kind === "over" ? "Run it back" : kind === "paused" ? "Back to the run" : "Start running";
      var action = kind === "paused" ? "resume" : "start";
      message.innerHTML = '<img src="Golden-Eared%20Elephant%20Mascot.png" alt=""><span class="section-kicker">' + (kind === "over" ? "RUN COMPLETE" : "VARA'S READY") + '</span><h2>' + title + '</h2><p>' + copy + '</p><button type="button" data-run-action="' + action + '">' + button + ' →</button>';
    }

    function finishRun() {
      if (mode !== "running") return;
      mode = "over";
      spawnDust(player.x + player.size / 2, ground, 7);
      stopMusic();
      tone(155, 0.28, "triangle", 0.04);
      if (!savedRound) {
        savedRound = true;
        recordRound("elephant-run", Math.floor(distance) + coinCount * 25, { distance: Math.floor(distance), coins: coinCount });
        updateChallenge("elephant-run", distance);
      }
      showRunnerMessage("over");
      draw();
    }

    function jump() {
      if (mode !== "running" || player.jumping) return;
      player.velocity = -670;
      player.jumping = true;
      spawnDust(player.x + player.size / 2, ground, 5);
      tone(540, 0.09, "sine", 0.04);
      if (navigator.vibrate) navigator.vibrate(14);
    }

    function update(delta) {
      var speed = 245 + Math.min(270, distance * 0.105);
      runClock += delta;
      distance += speed * delta / 8;
      player.velocity += 1750 * delta;
      player.y += player.velocity * delta;
      if (player.y >= ground - player.size) {
        if (player.jumping) spawnDust(player.x + player.size / 2, ground, 6);
        player.y = ground - player.size;
        player.velocity = 0;
        player.jumping = false;
      }
      spawnClock += delta;
      if (spawnClock >= Math.max(0.78, 1.35 - distance / 3200)) {
        spawnClock = 0;
        var obstacleHeight = 25 + Math.random() * 21;
        var obstacleWidth = 34 + Math.random() * 20;
        obstacles.push({
          x: width + 5,
          width: obstacleWidth,
          height: obstacleHeight,
          kind: Math.random() > 0.48 ? "log" : "rock"
        });
        if (Math.random() > 0.42) coins.push({
          x: width + obstacleWidth + 92,
          y: ground - obstacleHeight - 28 - Math.random() * 30,
          phase: Math.random() * Math.PI * 2
        });
      }
      obstacles.forEach(function (obstacle) { obstacle.x -= speed * delta; });
      coins.forEach(function (coin) {
        coin.x -= speed * delta;
        coin.phase += delta * 4;
      });
      dust.forEach(function (particle) {
        particle.x += particle.velocityX * delta;
        particle.y += particle.velocityY * delta;
        particle.velocityY += 150 * delta;
        particle.life -= delta;
      });
      dust = dust.filter(function (particle) { return particle.life > 0; });
      obstacles = obstacles.filter(function (obstacle) { return obstacle.x + obstacle.width > -10; });
      coins = coins.filter(function (coin) { return coin.x > -15; });
      var playerLeft = player.x + 9, playerRight = player.x + player.size - 8;
      var playerTop = player.y + 8, playerBottom = player.y + player.size - 3;
      if (obstacles.some(function (obstacle) {
        return playerRight > obstacle.x + 3 && playerLeft < obstacle.x + obstacle.width - 3 && playerBottom > ground - obstacle.height + 3;
      })) {
        finishRun();
        return;
      }
      var collected = coins.filter(function (coin) {
        return Math.abs((player.x + 31) - coin.x) < 29 && Math.abs((player.y + 29) - coin.y) < 32;
      });
      if (collected.length) {
        coinCount += collected.length;
        coins = coins.filter(function (coin) { return collected.indexOf(coin) === -1; });
        tone(870, 0.13, "sine", 0.05);
        updateHud();
      }
      updateHud();
    }

    function frame(timestamp) {
      if (cleaned || mode !== "running") return;
      var delta = lastTime ? Math.min(0.04, (timestamp - lastTime) / 1000) : 0;
      lastTime = timestamp;
      update(delta);
      draw();
      if (mode === "running") animationFrame = window.requestAnimationFrame(frame);
    }

    function run() {
      if (mode === "running" || cleaned) return;
      if (mode === "over") reset();
      mode = "running";
      overlay.hidden = true;
      lastTime = 0;
      startMusic();
      animationFrame = window.requestAnimationFrame(frame);
    }

    function pause() {
      if (mode !== "running") return;
      mode = "paused";
      window.cancelAnimationFrame(animationFrame);
      stopMusic();
      showRunnerMessage("paused");
      draw();
    }

    function reset() {
      window.cancelAnimationFrame(animationFrame);
      stopMusic();
      mode = "ready";
      player.y = ground - player.size;
      player.velocity = 0;
      player.jumping = false;
      obstacles = [];
      coins = [];
      dust = [];
      distance = 0;
      coinCount = 0;
      spawnClock = 0;
      runClock = 0;
      lastTime = 0;
      savedRound = false;
      distanceLabel.textContent = "0 m";
      coinLabel.textContent = "0";
      scoreLabel.textContent = "0";
      showRunnerMessage("ready");
      draw();
    }

    canvas.addEventListener("pointerdown", jump);
    canvas.addEventListener("keydown", function (event) {
      if ([" ", "ArrowUp", "w", "W"].includes(event.key)) {
        event.preventDefault();
        jump();
      }
    });
    overlay.addEventListener("click", function (event) {
      var button = event.target.closest("[data-run-action]");
      if (!button) return;
      if (button.getAttribute("data-run-action") === "resume") {
        mode = "ready";
        run();
      } else run();
    });
    var pauseButton = document.getElementById("runner-pause");
    pauseButton.addEventListener("click", function () {
      if (mode === "running") pause();
      else if (mode === "paused") run();
    });
    document.getElementById("runner-restart").addEventListener("click", reset);
    document.getElementById("runner-music").addEventListener("click", function () {
      musicEnabled = !musicEnabled;
      if (musicEnabled && mode === "running") startMusic();
      else stopMusic();
      if (musicEnabled && !audio()) {
        musicEnabled = false;
        showToast("Background music needs Web Audio support in this browser.");
      }
      updateAudioButtons();
    });
    document.getElementById("runner-effects").addEventListener("click", function () {
      effectsEnabled = !effectsEnabled;
      updateAudioButtons();
      if (effectsEnabled) tone(660, 0.1, "sine", 0.04);
    });
    window.addEventListener("resize", resize);
    resize();
    updateAudioButtons();
    showRunnerMessage("ready");
    updateHud();

    return function () {
      cleaned = true;
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", resize);
      stopMusic();
    };
  }

  function mountMemory() {
    var board = document.getElementById("memory-board");
    var movesLabel = document.getElementById("memory-moves");
    var timeLabel = document.getElementById("memory-time");
    var pairsLabel = document.getElementById("memory-pairs");
    var scoreLabel = document.getElementById("memory-score");
    var result = document.getElementById("memory-result");
    var difficulty = document.getElementById("memory-difficulty");
    var challengeButton = document.getElementById("memory-challenge");
    var shuffleButton = document.getElementById("memory-shuffle");
    var restartButton = document.getElementById("memory-restart");
    var musicButton = document.getElementById("memory-music");
    var soundButton = document.getElementById("memory-sound");
    var symbols = ["✦", "⌘", "◒", "△", "♧", "↗", "◇", "☼", "S", "◉", "⊙", "✧"];
    var cards = [];
    var deckOrder = [];
    var deckPairCount = 0;
    var flipped = [];
    var moves = 0;
    var matches = 0;
    var locked = false;
    var finished = false;
    var mismatchTimer = 0;
    var clockTimer = 0;
    var timerStartedAt = 0;
    var elapsedSeconds = 0;
    var challengeMode = false;
    var timeLimit = 0;
    var audioTimers = [];

    function pairCount() {
      return { easy: 6, medium: 8, hard: 10, expert: 12 }[difficulty.value] || 8;
    }

    function challengeDuration() {
      return Math.max(60, 150 - pairCount() * 5);
    }

    function formatTime(seconds) {
      var safeSeconds = Math.max(0, Math.floor(seconds));
      return String(Math.floor(safeSeconds / 60)).padStart(2, "0") + ":" + String(safeSeconds % 60).padStart(2, "0");
    }

    function roundScore() {
      if (!matches) return 0;
      var accuracyBonus = Math.max(0, matches * 2 - moves) * 18;
      var timeBonus = Math.max(0, (challengeMode ? timeLimit : 60) - elapsedSeconds) * 2;
      return matches * 180 + accuracyBonus + timeBonus;
    }

    function renderCards() {
      var columns = { easy: 3, medium: 4, hard: 5, expert: 6 }[difficulty.value] || 4;
      board.style.setProperty("--memory-columns", String(columns));
      var markup = cards.map(function (card, index) {
        var exposed = card.open || card.matched;
        var sparks = card.justMatched ? '<span class="memory-card-sparks" aria-hidden="true"><i>✦</i><i>✦</i><i>·</i></span>' : "";
        return '<button class="memory-card' + (card.open ? " is-revealed" : "") + (card.matched ? " is-matched" : "") + '" type="button" data-card-index="' + index + '" data-back="' + index % 4 + '" aria-label="' + (card.matched ? "Matched " + card.value : exposed ? "Card " + (index + 1) + ": " + card.value : "Reveal card " + (index + 1)) + '" aria-pressed="' + String(exposed) + '"' + (card.matched || finished ? " disabled" : "") + '><span class="memory-card-face" aria-hidden="true">' + (exposed ? card.value : "") + '</span>' + sparks + '</button>';
      }).join("");
      cards.forEach(function (card) { card.justMatched = false; });
      board.innerHTML = markup;
      movesLabel.textContent = String(moves);
      pairsLabel.textContent = matches + " / " + pairCount();
      scoreLabel.textContent = matches ? roundScore().toLocaleString() : "0";
    }

    function updateClock() {
      if (!timerStartedAt || finished) return;
      elapsedSeconds = Math.floor((Date.now() - timerStartedAt) / 1000);
      var remaining = challengeMode ? Math.max(0, timeLimit - elapsedSeconds) : elapsedSeconds;
      timeLabel.textContent = formatTime(remaining);
      timeLabel.classList.toggle("is-urgent", challengeMode && remaining <= 10);
      if (challengeMode && remaining === 0) timeoutRound();
    }

    function stopClock() {
      if (clockTimer) window.clearInterval(clockTimer);
      clockTimer = 0;
      if (timerStartedAt) elapsedSeconds = Math.floor((Date.now() - timerStartedAt) / 1000);
      var remaining = challengeMode ? Math.max(0, timeLimit - elapsedSeconds) : elapsedSeconds;
      timeLabel.textContent = formatTime(remaining);
      timeLabel.classList.toggle("is-urgent", challengeMode && remaining <= 10);
    }

    function startClock() {
      if (timerStartedAt || finished) return;
      timerStartedAt = Date.now();
      timeLabel.textContent = challengeMode ? formatTime(timeLimit) : "00:00";
      clockTimer = window.setInterval(updateClock, 250);
    }

    function starRating() {
      var accuracy = pairCount() / Math.max(1, moves);
      if (accuracy >= 0.88 && elapsedSeconds <= (challengeMode ? timeLimit * 0.55 : pairCount() * 10)) return 3;
      if (accuracy >= 0.62) return 2;
      return 1;
    }

    function playVictoryFanfare() {
      stopMusic();
      [523, 659, 784, 1047].forEach(function (frequency, index) {
        audioTimers.push(window.setTimeout(function () {
          tone(frequency, 0.22, "sine", 0.04);
        }, index * 115));
      });
    }

    function clearAudioTimers() {
      audioTimers.forEach(function (timer) { window.clearTimeout(timer); });
      audioTimers = [];
    }

    function showRoundResult(kind, score, stars) {
      var won = kind === "won";
      var starText = stars ? "★".repeat(stars) + "☆".repeat(3 - stars) : "No stars this time";
      result.innerHTML = '<div class="game-result-banner memory-result-card"><img src="Golden-Eared%20Elephant%20Mascot.png" alt=""><span class="memory-result-copy"><span class="section-kicker">' + (won ? "ROUND COMPLETE" : "TIME CHALLENGE") + '</span><strong>' + (won ? "Beautifully matched." : "Time is up.") + '</strong><span class="memory-star-rating" aria-label="' + (stars ? stars + (stars === 1 ? " star" : " stars") : "No stars") + '">' + starText + '</span><small>' + (won ? moves + " moves · " + formatTime(elapsedSeconds) + " · " : matches + " pairs found · ") + score.toLocaleString() + ' points</small></span><button type="button" data-memory-again>' + (won ? "Play again" : "Try again") + ' →</button></div>';
      result.querySelector("[data-memory-again]").addEventListener("click", function () { startRound(true); });
    }

    function timeoutRound() {
      if (finished) return;
      finished = true;
      window.clearTimeout(mismatchTimer);
      cards.forEach(function (card) { if (!card.matched) card.open = false; });
      flipped = [];
      stopClock();
      var score = roundScore();
      recordRound("memory-match", score, { won: false, moves: moves, time: elapsedSeconds, stars: 0 });
      showRoundResult("timeout", score, 0);
      renderCards();
    }

    function startRound(shouldShuffle) {
      window.clearTimeout(mismatchTimer);
      clearAudioTimers();
      if (clockTimer) window.clearInterval(clockTimer);
      clockTimer = 0;
      timerStartedAt = 0;
      elapsedSeconds = 0;
      var pairs = pairCount();
      if (shouldShuffle || deckPairCount !== pairs) {
        var chosen = symbols.slice(0, pairs);
        deckOrder = chosen.concat(chosen);
        for (var i = deckOrder.length - 1; i > 0; i--) {
          var swap = Math.floor(Math.random() * (i + 1));
          var item = deckOrder[i]; deckOrder[i] = deckOrder[swap]; deckOrder[swap] = item;
        }
        deckPairCount = pairs;
      }
      cards = deckOrder.map(function (value) { return { value: value, open: false, matched: false, justMatched: false }; });
      flipped = [];
      moves = 0;
      matches = 0;
      locked = false;
      finished = false;
      timeLimit = challengeDuration();
      timeLabel.textContent = challengeMode ? formatTime(timeLimit) : "00:00";
      timeLabel.classList.remove("is-urgent");
      result.innerHTML = "";
      renderCards();
      if (musicEnabled) startMusic();
    }

    function finishRound() {
      if (challengeMode && timerStartedAt && (Date.now() - timerStartedAt) / 1000 >= timeLimit) {
        timeoutRound();
        return;
      }
      finished = true;
      stopClock();
      var score = roundScore();
      var stars = starRating();
      recordRound("memory-match", score, { won: true, moves: moves, time: elapsedSeconds, stars: stars, timed: challengeMode });
      playVictoryFanfare();
      showRoundResult("won", score, stars);
      updateChallenge("memory-match", 1);
    }

    board.addEventListener("click", function (event) {
      var button = event.target.closest("[data-card-index]");
      if (!button || locked || finished) return;
      var index = Number(button.getAttribute("data-card-index"));
      var card = cards[index];
      if (!card || card.open || card.matched) return;
      startClock();
      card.open = true;
      flipped.push(index);
      tone(480 + index * 13, 0.08, "sine", 0.025);
      if (flipped.length === 2) {
        moves += 1;
        var first = cards[flipped[0]], second = cards[flipped[1]];
        if (first.value === second.value) {
          first.matched = true;
          second.matched = true;
          first.justMatched = true;
          second.justMatched = true;
          matches += 1;
          flipped = [];
          tone(760, 0.15, "sine", 0.035);
          audioTimers.push(window.setTimeout(function () { tone(960, 0.18, "sine", 0.025); }, 70));
          renderCards();
          if (matches === cards.length / 2) finishRound();
        } else {
          locked = true;
          renderCards();
          tone(210, 0.18, "triangle", 0.035);
          mismatchTimer = window.setTimeout(function () {
            flipped.forEach(function (cardIndex) { cards[cardIndex].open = false; });
            flipped = [];
            locked = false;
            mismatchTimer = 0;
            renderCards();
          }, 700);
          return;
        }
      }
      renderCards();
    });
    shuffleButton.addEventListener("click", function () { startRound(true); });
    restartButton.addEventListener("click", function () { startRound(false); });
    difficulty.addEventListener("change", function () { startRound(true); });
    challengeButton.addEventListener("click", function () {
      challengeMode = !challengeMode;
      challengeButton.setAttribute("aria-pressed", String(challengeMode));
      challengeButton.textContent = challengeMode ? "◷ Timed challenge on" : "◷ Timed challenge";
      startRound(false);
    });
    musicButton.addEventListener("click", function () {
      musicEnabled = !musicEnabled;
      if (musicEnabled && !audio()) {
        musicEnabled = false;
        showToast("Background music needs Web Audio support in this browser.");
      } else if (musicEnabled) startMusic();
      else stopMusic();
      musicButton.textContent = musicEnabled ? "♫ Music on" : "♫ Music off";
      musicButton.setAttribute("aria-pressed", String(musicEnabled));
    });
    soundButton.addEventListener("click", function () {
      effectsEnabled = !effectsEnabled;
      soundButton.textContent = effectsEnabled ? "♪ Sound on" : "♪ Sound off";
      soundButton.setAttribute("aria-pressed", String(effectsEnabled));
      if (effectsEnabled) tone(660, 0.1, "sine", 0.04);
    });
    startRound(true);

    return function () {
      window.clearTimeout(mismatchTimer);
      if (clockTimer) window.clearInterval(clockTimer);
      clearAudioTimers();
      stopMusic();
    };
  }

  function mount2048() {
    var boardElement = document.getElementById("merge-board");
    var scoreElement = document.getElementById("merge-score");
    var bestElement = document.getElementById("merge-best");
    var undoButton = document.getElementById("merge-undo");
    var overlay = document.getElementById("merge-overlay");
    var overlayContent = document.getElementById("merge-overlay-content");
    var board = [];
    var score = 0;
    var undo = null;
    var won = false;
    var roundRecorded = false;
    var touchStart = null;
    var cleaned = false;
    var spawnedTiles = [];
    var mergedTiles = [];

    function emptyBoard() {
      return Array.from({ length: 4 }, function () { return [0, 0, 0, 0]; });
    }

    function addTile() {
      var empty = [];
      board.forEach(function (row, rowIndex) {
        row.forEach(function (value, columnIndex) {
          if (!value) empty.push([rowIndex, columnIndex]);
        });
      });
      if (!empty.length) return;
      var spot = empty[Math.floor(Math.random() * empty.length)];
      board[spot[0]][spot[1]] = Math.random() < 0.9 ? 2 : 4;
      spawnedTiles.push(spot[0] + "-" + spot[1]);
    }

    function largestTile() {
      return Math.max.apply(Math, board.reduce(function (all, row) { return all.concat(row); }, [0]));
    }

    function renderBoard() {
      boardElement.innerHTML = board.map(function (row, rowIndex) {
        return row.map(function (value, columnIndex) {
          var position = rowIndex + "-" + columnIndex;
          var motionClass = (spawnedTiles.indexOf(position) !== -1 ? " is-new" : "") + (mergedTiles.indexOf(position) !== -1 ? " is-merged" : "");
          return '<div class="grid2048-cell' + (value ? " tile-" + value : "") + motionClass + '" role="gridcell" aria-label="' + (value || "empty") + '" data-position="' + position + '">' + (value || "") + '</div>';
        }).join("");
      }).join("");
      spawnedTiles = [];
      mergedTiles = [];
      scoreElement.textContent = score.toLocaleString();
      var best = Math.max(gameProgress("2048").best || 0, score);
      bestElement.textContent = best.toLocaleString();
      undoButton.disabled = !undo;
      undoButton.style.opacity = undo ? "1" : ".45";
      saveLiveBest();
    }

    function saveLiveBest() {
      var saved = gameProgress("2048");
      if (score > (saved.best || 0)) {
        saved.best = score;
        profile.games["2048"] = saved;
        persist();
        renderGameBests();
      }
    }

    function hasMoves() {
      for (var row = 0; row < 4; row++) {
        for (var column = 0; column < 4; column++) {
          if (!board[row][column]) return true;
          if (column < 3 && board[row][column] === board[row][column + 1]) return true;
          if (row < 3 && board[row][column] === board[row + 1][column]) return true;
        }
      }
      return false;
    }

    function reportRound() {
      if (roundRecorded) return;
      roundRecorded = true;
      recordRound("2048", score, { won: won, maxTile: largestTile() });
    }

    function showOverlay(kind) {
      overlay.hidden = false;
      var isWin = kind === "win";
      overlayContent.innerHTML = '<img src="Golden-Eared%20Elephant%20Mascot.png" alt=""><span class="section-kicker">' + (isWin ? "A BIG, BEAUTIFUL MERGE" : "NICE TRY, CLEVER THINKER") + '</span><h2>' + (isWin ? "You made 2048!" : "No more moves.") + '</h2><p>' + (isWin ? "Vara is impressed. You can finish the round or keep exploring bigger tiles." : "That board is full, but every tile you made moved you forward.") + '</p>' + (isWin ? '<button type="button" id="merge-continue">Keep playing</button><button type="button" id="merge-overlay-restart">Start a new game</button>' : '<button type="button" id="merge-overlay-restart">Try another board</button>') + '';
      var continueButton = document.getElementById("merge-continue");
      if (continueButton) continueButton.addEventListener("click", function () { overlay.hidden = true; });
      document.getElementById("merge-overlay-restart").addEventListener("click", newGame);
    }

    function newGame() {
      board = emptyBoard();
      score = 0;
      undo = null;
      won = false;
      roundRecorded = false;
      spawnedTiles = [];
      mergedTiles = [];
      overlay.hidden = true;
      addTile();
      addTile();
      renderBoard();
    }

    function move(direction) {
      if (cleaned || !overlay.hidden) return;
      var next = emptyBoard();
      var changed = false;
      var gained = 0;
      mergedTiles = [];
      for (var line = 0; line < 4; line++) {
        var positions = [];
        for (var offset = 0; offset < 4; offset++) {
          if (direction === "left") positions.push([line, offset]);
          if (direction === "right") positions.push([line, 3 - offset]);
          if (direction === "up") positions.push([offset, line]);
          if (direction === "down") positions.push([3 - offset, line]);
        }
        var values = positions.map(function (position) { return board[position[0]][position[1]]; }).filter(Boolean);
        var merged = [];
        for (var index = 0; index < values.length; index++) {
          if (values[index] === values[index + 1]) {
            var doubled = values[index] * 2;
            mergedTiles.push(positions[merged.length][0] + "-" + positions[merged.length][1]);
            merged.push(doubled);
            gained += doubled;
            index += 1;
          } else merged.push(values[index]);
        }
        while (merged.length < 4) merged.push(0);
        positions.forEach(function (position, index) {
          next[position[0]][position[1]] = merged[index];
          if (merged[index] !== board[position[0]][position[1]]) changed = true;
        });
      }
      if (!changed) return;
      undo = { board: board.map(function (row) { return row.slice(); }), score: score };
      board = next;
      score += gained;
      addTile();
      tone(gained ? 640 : 430, 0.075, "sine", 0.024);
      renderBoard();
      var highTile = largestTile();
      updateChallenge("2048", highTile);
      if (highTile >= 512) unlockBadge("big-merge");
      var currentBest = gameProgress("2048").best || 0;
      if (highTile >= 2048 && !won) {
        won = true;
        tone(830, 0.24, "sine", 0.04);
        reportRound();
        showOverlay("win");
      } else if (!hasMoves()) {
        tone(190, 0.22, "triangle", 0.04);
        reportRound();
        showOverlay("over");
      }
      if (score > currentBest) renderGameBests();
    }

    function undoMove() {
      if (!undo) return;
      board = undo.board.map(function (row) { return row.slice(); });
      score = undo.score;
      undo = null;
      overlay.hidden = true;
      renderBoard();
    }

    function onKey(event) {
      if (!gameView.hidden && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key) && !(event.target instanceof Element && event.target.matches("input,textarea,select"))) {
        event.preventDefault();
        move(event.key.slice(5).toLowerCase());
      }
    }

    function onTouchStart(event) {
      if (event.touches.length !== 1) return;
      touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    }

    function onTouchEnd(event) {
      if (!touchStart || !event.changedTouches.length) return;
      var deltaX = event.changedTouches[0].clientX - touchStart.x;
      var deltaY = event.changedTouches[0].clientY - touchStart.y;
      touchStart = null;
      if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < 25) return;
      move(Math.abs(deltaX) > Math.abs(deltaY) ? deltaX > 0 ? "right" : "left" : deltaY > 0 ? "down" : "up");
    }

    window.addEventListener("keydown", onKey);
    boardElement.addEventListener("touchstart", onTouchStart, { passive: true });
    boardElement.addEventListener("touchend", onTouchEnd, { passive: true });
    document.getElementById("merge-restart").addEventListener("click", newGame);
    document.getElementById("merge-toolbar-restart").addEventListener("click", newGame);
    undoButton.addEventListener("click", undoMove);
    newGame();

    return function () {
      cleaned = true;
      window.removeEventListener("keydown", onKey);
      boardElement.removeEventListener("touchstart", onTouchStart);
      boardElement.removeEventListener("touchend", onTouchEnd);
    };
  }

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    if (mobileMenu.classList.contains("open")) setMenuOpen(false);
    else if (activeGameId === "elephant-run") {
      var pause = document.getElementById("runner-pause");
      if (pause) pause.click();
    }
  });

  function initArcadeScrollStory() {
    var hero = document.querySelector(".arcade-hero");
    var stage = hero && hero.querySelector(".arcade-hero-sticky");
    var caption = document.getElementById("arcade-scene-caption");
    if (!hero || !stage) return;

    var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    var framePending = false;
    function updateScene() {
      framePending = false;
      if (homeView.hidden) return;

      var travel = hero.offsetHeight - stage.clientHeight;
      var progress = reducedMotion.matches ? 1 : travel > 0
        ? Math.max(0, Math.min(1, (window.scrollY - hero.offsetTop) / travel))
        : 1;
      var dropDistance = Math.min(stage.clientHeight * 0.4, 360) * progress;

      hero.style.setProperty("--scene-progress", progress.toFixed(3));
      hero.style.setProperty("--fall-distance", dropDistance.toFixed(1) + "px");
      hero.style.setProperty("--fall-tilt", (12 * (1 - progress)).toFixed(1) + "deg");
      hero.style.setProperty("--fall-pitch", (18 * (1 - progress)).toFixed(1) + "deg");
      hero.style.setProperty("--sun-drift", (-28 * progress).toFixed(1) + "px");
      hero.style.setProperty("--ridge-back-shift", (-58 * progress).toFixed(1) + "px");
      hero.style.setProperty("--ridge-front-shift", (-35 * progress).toFixed(1) + "px");
      hero.style.setProperty("--shadow-scale", (0.42 + progress * 0.58).toFixed(3));
      hero.style.setProperty("--shadow-opacity", (0.2 + progress * 0.58).toFixed(3));
      hero.style.setProperty("--coin-one-fall", (dropDistance * 0.76).toFixed(1) + "px");
      hero.style.setProperty("--coin-two-fall", (dropDistance * 0.58).toFixed(1) + "px");
      hero.style.setProperty("--token-one-fall", (dropDistance * 0.9).toFixed(1) + "px");
      hero.style.setProperty("--token-two-fall", (dropDistance * 0.68).toFixed(1) + "px");
      if (caption) caption.textContent = progress > 0.88 ? "VARA HAS LANDED · PICK A GAME" : "SCROLL TO DROP VARA IN";
    }

    function scheduleSceneUpdate() {
      if (framePending) return;
      framePending = true;
      window.requestAnimationFrame(updateScene);
    }

    window.addEventListener("scroll", scheduleSceneUpdate, { passive: true });
    window.addEventListener("resize", scheduleSceneUpdate);
    updateScene();
  }

  initArcadeScrollStory();
  renderProfile();
  renderHighScores();
  renderGameBests();
  routeFromHash();
})();
