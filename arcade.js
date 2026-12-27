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
      description: "Find every matching pair. The fewer turns you need, the brighter your score.",
      tip: "Flip two cards at a time. Pick a difficulty before you start, or change it between rounds.",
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
    if (id === "memory-match") return '<div class="memory-play-shell"><div class="memory-status"><div><span>MOVES</span><strong id="memory-moves">0</strong></div><div><span>PAIRS</span><strong id="memory-pairs">0 / 6</strong></div><div><span>ROUND SCORE</span><strong id="memory-score">0</strong></div></div><div class="memory-board" id="memory-board" role="group" aria-label="Memory Match cards"></div><div class="memory-result-banner" id="memory-result" aria-live="polite"></div></div>';
    return '<div class="grid2048-shell"><div class="grid2048-top"><div class="grid2048-score"><div class="grid2048-score-box"><span>SCORE</span><strong id="merge-score">0</strong></div><div class="grid2048-score-box"><span>BEST</span><strong id="merge-best">0</strong></div></div><button type="button" id="merge-restart">↻ New game</button></div><div class="grid2048-board" id="merge-board" role="grid" aria-label="2048 puzzle board"></div><div class="grid2048-tools"><p>Swipe or use your arrow keys.</p><div><button type="button" id="merge-undo">↶ Undo</button></div></div><div class="grid2048-overlay" id="merge-overlay" hidden><div id="merge-overlay-content"></div></div></div>';
  }

  function gameToolbar(id) {
    if (id === "memory-match") return '<div class="game-toolbar-group"><span class="game-toolbar-label">PICK A PACE</span><label class="sr-only" for="memory-difficulty">Memory Match difficulty</label><select id="memory-difficulty"><option value="easy">Easy · 12 cards</option><option value="steady" selected>Steady · 16 cards</option><option value="sharp">Sharp · 24 cards</option></select></div><div class="game-toolbar-group"><span class="game-toolbar-label">MATCH EVERY PAIR TO WIN</span><button type="button" id="memory-restart">↻ Shuffle cards</button></div>';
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

    function resize() {
      var ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    }

    function draw() {
      context.clearRect(0, 0, width, height);
      context.fillStyle = "#c09b62";
      context.fillRect(0, 0, width, height);
      context.fillStyle = "#f0c976";
      context.beginPath();
      context.arc(795, 71, 36, 0, Math.PI * 2);
      context.fill();
      drawCloud(245, 77, 0.85);
      drawCloud(582, 121, 0.62);
      context.fillStyle = "#8b6944";
      context.beginPath();
      context.moveTo(0, 188); context.quadraticCurveTo(180, 129, 348, 183); context.quadraticCurveTo(549, 118, 740, 178); context.quadraticCurveTo(852, 141, 960, 165); context.lineTo(960, 280); context.lineTo(0, 280); context.closePath(); context.fill();
      context.fillStyle = "#64805b";
      context.beginPath();
      context.moveTo(0, 215); context.quadraticCurveTo(190, 160, 385, 218); context.quadraticCurveTo(568, 178, 741, 214); context.quadraticCurveTo(856, 171, 960, 202); context.lineTo(960, 282); context.lineTo(0, 282); context.closePath(); context.fill();
      context.fillStyle = "#4e3926";
      context.fillRect(0, ground, width, height - ground);
      context.fillStyle = "rgba(244,237,223,.16)";
      context.fillRect(0, ground, width, 2);
      for (var stripe = -20; stripe < width + 40; stripe += 74) {
        var shift = mode === "running" ? distance % 74 : 0;
        context.fillStyle = "rgba(240,201,118,.27)";
        context.fillRect(stripe - shift, ground + 33, 33, 3);
      }
      context.fillStyle = "rgba(36,24,16,.2)";
      context.beginPath();
      context.ellipse(player.x + 31, ground + 1, 29, 5, 0, 0, Math.PI * 2);
      context.fill();
      if (mascot.complete && mascot.naturalWidth) {
        context.drawImage(mascot, player.x, player.y, player.size, player.size);
      } else {
        drawFallbackElephant(player.x, player.y);
      }
      obstacles.forEach(function (obstacle) {
        context.fillStyle = "#352316";
        context.fillRect(obstacle.x, ground - obstacle.height, obstacle.width, obstacle.height);
        context.fillStyle = "#8d6944";
        context.fillRect(obstacle.x + 5, ground - obstacle.height + 5, Math.max(6, obstacle.width - 10), 4);
      });
      coins.forEach(function (coin) {
        context.fillStyle = "rgba(240,201,118,.22)";
        context.beginPath(); context.arc(coin.x, coin.y, 15, 0, Math.PI * 2); context.fill();
        context.fillStyle = "#f0c976";
        context.beginPath(); context.arc(coin.x, coin.y, 9, 0, Math.PI * 2); context.fill();
        context.fillStyle = "#68441d";
        context.font = "bold 10px Georgia";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText("S", coin.x, coin.y + 1);
      });
    }

    function drawCloud(x, y, scale) {
      context.fillStyle = "rgba(255,246,226,.57)";
      context.beginPath();
      context.arc(x, y, 13 * scale, 0, Math.PI * 2);
      context.arc(x + 16 * scale, y - 6 * scale, 18 * scale, 0, Math.PI * 2);
      context.arc(x + 36 * scale, y, 12 * scale, 0, Math.PI * 2);
      context.fill();
      context.fillRect(x - 1, y - 1, 38 * scale, 12 * scale);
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
      tone(540, 0.09, "sine", 0.04);
      if (navigator.vibrate) navigator.vibrate(14);
    }

    function update(delta) {
      var speed = 245 + Math.min(270, distance * 0.105);
      distance += speed * delta / 8;
      player.velocity += 1750 * delta;
      player.y += player.velocity * delta;
      if (player.y >= ground - player.size) {
        player.y = ground - player.size;
        player.velocity = 0;
        player.jumping = false;
      }
      spawnClock += delta;
      if (spawnClock >= Math.max(0.78, 1.35 - distance / 3200)) {
        spawnClock = 0;
        var obstacleHeight = 25 + Math.random() * 21;
        obstacles.push({ x: width + 5, width: 22 + Math.random() * 17, height: obstacleHeight });
        if (Math.random() > 0.42) coins.push({ x: width + 105, y: ground - obstacleHeight - 28 - Math.random() * 30 });
      }
      obstacles.forEach(function (obstacle) { obstacle.x -= speed * delta; });
      coins.forEach(function (coin) { coin.x -= speed * delta; });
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
      distance = 0;
      coinCount = 0;
      spawnClock = 0;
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
    var pairsLabel = document.getElementById("memory-pairs");
    var scoreLabel = document.getElementById("memory-score");
    var result = document.getElementById("memory-result");
    var difficulty = document.getElementById("memory-difficulty");
    var symbols = ["✦", "⌘", "◒", "△", "♧", "↗", "◇", "☼", "S", "◉", "⊙", "✧"];
    var cards = [];
    var flipped = [];
    var moves = 0;
    var matches = 0;
    var locked = false;
    var finished = false;
    var mismatchTimer = 0;

    function roundScore() {
      var pairs = cards.length / 2;
      return Math.max(100, pairs * 200 - Math.max(0, moves - pairs * 2) * 12);
    }

    function renderCards() {
      board.style.setProperty("--memory-columns", difficulty.value === "easy" ? "3" : difficulty.value === "sharp" ? "6" : "4");
      board.innerHTML = cards.map(function (card, index) {
        var exposed = card.open || card.matched;
        return '<button class="memory-card' + (card.open ? " is-revealed" : "") + (card.matched ? " is-matched" : "") + '" type="button" data-card-index="' + index + '" aria-label="' + (card.matched ? "Matched " + card.value : exposed ? "Card " + (index + 1) + ": " + card.value : "Reveal card " + (index + 1)) + '" aria-pressed="' + String(exposed) + '"' + (card.matched || finished ? " disabled" : "") + '>' + (exposed ? card.value : "") + '</button>';
      }).join("");
      movesLabel.textContent = String(moves);
      pairsLabel.textContent = matches + " / " + cards.length / 2;
      scoreLabel.textContent = matches ? roundScore().toLocaleString() : "0";
    }

    function startRound() {
      window.clearTimeout(mismatchTimer);
      var pairs = difficulty.value === "easy" ? 6 : difficulty.value === "sharp" ? 12 : 8;
      var chosen = symbols.slice(0, pairs);
      cards = chosen.concat(chosen).map(function (value, index) { return { value: value, id: index, open: false, matched: false }; });
      for (var i = cards.length - 1; i > 0; i--) {
        var swap = Math.floor(Math.random() * (i + 1));
        var item = cards[i]; cards[i] = cards[swap]; cards[swap] = item;
      }
      flipped = [];
      moves = 0;
      matches = 0;
      locked = false;
      finished = false;
      result.innerHTML = "";
      renderCards();
    }

    function finishRound() {
      finished = true;
      var score = roundScore();
      recordRound("memory-match", score, { won: true, moves: moves });
      result.innerHTML = '<div class="game-result-banner"><img src="Golden-Eared%20Elephant%20Mascot.png" alt=""><span>All pairs found in ' + moves + ' moves. Vara says, “Your memory is magnificent.” +' + score.toLocaleString() + ' points</span></div>';
      updateChallenge("memory-match", 1);
      renderCards();
    }

    board.addEventListener("click", function (event) {
      var button = event.target.closest("[data-card-index]");
      if (!button || locked || finished) return;
      var index = Number(button.getAttribute("data-card-index"));
      var card = cards[index];
      if (!card || card.open || card.matched) return;
      card.open = true;
      flipped.push(index);
      tone(480 + index * 13, 0.08, "sine", 0.025);
      if (flipped.length === 2) {
        moves += 1;
        var first = cards[flipped[0]], second = cards[flipped[1]];
        if (first.value === second.value) {
          first.matched = true;
          second.matched = true;
          matches += 1;
          flipped = [];
          tone(760, 0.15, "sine", 0.035);
          renderCards();
          if (matches === cards.length / 2) finishRound();
        } else {
          locked = true;
          renderCards();
          mismatchTimer = window.setTimeout(function () {
            flipped.forEach(function (cardIndex) { cards[cardIndex].open = false; });
            flipped = [];
            locked = false;
            renderCards();
          }, 700);
          return;
        }
      }
      renderCards();
    });
    document.getElementById("memory-restart").addEventListener("click", startRound);
    difficulty.addEventListener("change", startRound);
    startRound();

    return function () { window.clearTimeout(mismatchTimer); };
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
    }

    function largestTile() {
      return Math.max.apply(Math, board.reduce(function (all, row) { return all.concat(row); }, [0]));
    }

    function renderBoard() {
      boardElement.innerHTML = board.map(function (row, rowIndex) {
        return row.map(function (value, columnIndex) {
          return '<div class="grid2048-cell' + (value ? " tile-" + value : "") + '" role="gridcell" aria-label="' + (value || "empty") + '" data-position="' + rowIndex + "-" + columnIndex + '">' + (value || "") + '</div>';
        }).join("");
      }).join("");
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

  renderProfile();
  renderHighScores();
  renderGameBests();
  routeFromHash();
})();
