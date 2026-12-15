// OffLeg — shared page behaviour: theme toggle, theme-aware icons, footer year, NewEye downloads,
// and on the home page the departure board.
// The saved/system theme is applied by a small inline script in each page's <head>
// so the page never flashes the wrong colours on load.
(function () {
  var root = document.documentElement;

  // Light pages show dark icons; dark pages show light ones. Each such <img> holds its light-theme
  // picture in src and its dark-theme picture in data-dark-src.
  function syncIcons() {
    var dark = root.getAttribute('data-theme') === 'dark';
    var icons = document.querySelectorAll('img[data-dark-src]');
    for (var i = 0; i < icons.length; i++) {
      var img = icons[i];
      if (!img.hasAttribute('data-light-src')) img.setAttribute('data-light-src', img.getAttribute('src'));
      img.setAttribute('src', img.getAttribute(dark ? 'data-dark-src' : 'data-light-src'));
    }
    var toggle = document.querySelector('.theme-toggle');
    if (toggle) toggle.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
  }

  var toggle = document.querySelector('.theme-toggle');
  if (toggle) {
    toggle.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('theme', next); } catch (e) {}
      syncIcons();
    });
  }

  var years = document.querySelectorAll('[data-year]');
  for (var i = 0; i < years.length; i++) years[i].textContent = new Date().getFullYear();

  var releaseVersion = document.querySelector('[data-neweye-version]');
  var releaseLinks = document.querySelectorAll('[data-neweye-asset]');
  if (releaseVersion || releaseLinks.length) {
    fetch('https://api.github.com/repos/offleg/neweye-releases/releases/latest')
      .then(function (response) {
        if (!response.ok) throw new Error('Release request failed');
        return response.json();
      })
      .then(function (release) {
        if (releaseVersion && release.tag_name) releaseVersion.textContent = release.tag_name.replace(/^v/, '');
        for (var j = 0; j < releaseLinks.length; j++) {
          var ending = releaseLinks[j].getAttribute('data-neweye-asset');
          var asset = release.assets.find(function (item) { return item.name.endsWith(ending); });
          if (asset && asset.browser_download_url.indexOf('https://github.com/offleg/neweye-releases/releases/download/') === 0) {
            releaseLinks[j].href = asset.browser_download_url;
          }
        }
      })
      .catch(function () {
        // The buttons still open the latest release page if GitHub's API is unavailable.
      });
  }

  var board = document.querySelector('.flapboard');
  if (board) departureBoard(board);

  syncIcons();

  // The board shows the visitor's own time, and each letter flips over a few times before it settles,
  // like a split-flap station board. Screen readers get the plain text.
  function departureBoard(board) {
    var clock = board.querySelector('.board-clock');
    function tick() {
      var now = new Date();
      clock.textContent = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
      setTimeout(tick, (60 - now.getSeconds()) * 1000);
    }
    tick();

    var letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    var cells = [];
    var fields = board.querySelectorAll('[data-flap]');
    for (var f = 0; f < fields.length; f++) {
      var text = fields[f].textContent;
      fields[f].textContent = '';
      var spoken = document.createElement('span');
      spoken.className = 'visually-hidden';
      spoken.textContent = text;
      fields[f].appendChild(spoken);
      for (var c = 0; c < text.length; c++) {
        var cell = document.createElement('span');
        cell.className = 'flap';
        cell.setAttribute('aria-hidden', 'true');
        cell.textContent = text[c];
        fields[f].appendChild(cell);
        if (text[c] !== ' ') cells.push(cell);
      }
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window) || !Element.prototype.animate) return;

    function wait(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
    function turn(cell, letter) {
      return cell.animate([{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(-90deg)' }], { duration: 55, easing: 'ease-in' }).finished
        .then(function () {
          cell.textContent = letter;
          return cell.animate([{ transform: 'rotateX(90deg)' }, { transform: 'rotateX(0deg)' }], { duration: 55, easing: 'ease-out' }).finished;
        });
    }
    function settle(cell, order) {
      var final = cell.textContent;
      var chain = wait(order * 14);
      var spins = 3 + Math.floor(Math.random() * 5);
      for (var k = 0; k < spins; k++) {
        chain = chain.then(function () { return turn(cell, letters[Math.floor(Math.random() * letters.length)]); });
      }
      return chain.then(function () { return turn(cell, final); });
    }

    new IntersectionObserver(function (entries, observer) {
      if (!entries[0].isIntersecting) return;
      observer.disconnect();
      cells.forEach(settle);
    }, { threshold: 0.4 }).observe(board);

    var face = board.querySelector('.flapboard-face');
    board.addEventListener('pointermove', function (e) {
      var r = board.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      face.style.transform = 'rotateX(' + (-y * 6) + 'deg) rotateY(' + (x * 8) + 'deg)';
    });
    board.addEventListener('pointerleave', function () { face.style.transform = ''; });
  }
})();
