export const VIEWER_SCRIPT = `
(function () {
  var dataNode = document.getElementById("sheet-data");
  if (!dataNode) return;
  var data = JSON.parse(dataNode.textContent || "{}");
  var dialog = document.getElementById("viewer");
  var image = document.getElementById("viewer-image");
  var fail = document.getElementById("viewer-fail");
  var label = document.getElementById("viewer-label");
  var screenIndex = 0;
  var stateIndex = 0;
  var opener = null;
  var showingNormal = false;
  var states = data.states || [];

  function cell(screen, state) {
    var row = data.screens[screen];
    return row && row.cells ? row.cells[state] : null;
  }

  function render() {
    var screen = data.screens[screenIndex];
    var state = states[stateIndex];
    if (!screen || !state) return;
    var current = showingNormal ? cell(screenIndex, "normal") : cell(screenIndex, state);
    label.textContent = screen.path + ", " + (showingNormal ? "Normal" : data.labels[state]);
    if (current && current.image) {
      image.hidden = false;
      fail.hidden = true;
      image.src = current.image;
      image.alt = screen.path + " " + (showingNormal ? "normal" : data.labels[state]);
    } else {
      image.hidden = true;
      fail.hidden = false;
      fail.textContent = (current && current.error) || "Capture failed";
    }
  }

  function open(screen, state, button) {
    screenIndex = screen;
    stateIndex = Math.max(0, states.indexOf(state));
    opener = button;
    showingNormal = false;
    render();
    dialog.showModal();
  }

  function close() {
    if (dialog.open) dialog.close();
    if (opener) opener.focus();
  }

  document.querySelectorAll("[data-frame]").forEach(function (button) {
    button.addEventListener("click", function () {
      open(Number(button.getAttribute("data-screen")), button.getAttribute("data-state"), button);
    });
  });

  dialog.addEventListener("cancel", function (event) {
    event.preventDefault();
    close();
  });

  document.addEventListener("keydown", function (event) {
    if (!dialog.open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      stateIndex = Math.min(states.length - 1, stateIndex + 1);
      showingNormal = false;
      render();
      return;
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      stateIndex = Math.max(0, stateIndex - 1);
      showingNormal = false;
      render();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      screenIndex = Math.min(data.screens.length - 1, screenIndex + 1);
      showingNormal = false;
      render();
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      screenIndex = Math.max(0, screenIndex - 1);
      showingNormal = false;
      render();
      return;
    }
    if (event.key === " " || event.code === "Space") {
      event.preventDefault();
      if (!showingNormal) {
        showingNormal = true;
        render();
      }
    }
  });

  document.addEventListener("keyup", function (event) {
    if (!dialog.open) return;
    if (event.key === " " || event.code === "Space") {
      event.preventDefault();
      showingNormal = false;
      render();
    }
  });
})();
`.trim();
