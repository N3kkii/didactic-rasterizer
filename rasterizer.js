function createControls(animateInitial = true) {
  const root = Object.assign(document.createElement("div"), { className: "rasterizer-controls" });
  const prev = Object.assign(document.createElement("button"), { textContent: "◀" });
  const next = Object.assign(document.createElement("button"), { textContent: "▶" });
  const slider = Object.assign(document.createElement("input"), { type: "range", min: 0, value: 0 });
  const animate = Object.assign(document.createElement("input"), { type: "checkbox", checked: animateInitial });
 
  const label = document.createElement("label");
  label.append(animate, " Animate");
 
  root.append(prev, slider, next, label);
 
  return { root, prev, next, slider, animate };
}
 
// Draw pixels
function drawPixels(ctx, pixels, gs) {
  for (const [x, y, r, g, b] of pixels) {
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.fillRect(x * gs, y * gs, gs, gs);
  }
}
 
// Draw lines
function drawLines(ctx, lines, gs) {
  for (const l of lines) {
    ctx.strokeStyle = `rgb(${l.c[0]}, ${l.c[1]}, ${l.c[2]})`;
    ctx.lineWidth = l.w;
    ctx.beginPath();
    ctx.moveTo((l.p0[0] + 0.5) * gs, (l.p0[1] + 0.5) * gs);
    ctx.lineTo((l.p1[0] + 0.5) * gs, (l.p1[1] + 0.5) * gs);
    ctx.stroke();
  }
}
 
// Draw grid
function drawGrid(ctx, w, h, gs) {
  ctx.strokeStyle = "rgba(0, 0, 0, 0.15)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x++) {
    ctx.beginPath(); ctx.moveTo(x * gs, 0); ctx.lineTo(x * gs, h * gs); ctx.stroke();
  }
  for (let y = 0; y <= h; y++) {
    ctx.beginPath(); ctx.moveTo(0, y * gs); ctx.lineTo(w * gs, y * gs); ctx.stroke();
  }
}
 
// Draw points
function drawVertices(ctx, vertices, gs) {
  ctx.fillStyle = `rgb(255, 0, 0)`;
  ctx.strokeStyle = `rgb(118, 58, 58)`;
  ctx.lineWidth = 3;
  for (const [x, y] of vertices) {
    ctx.beginPath();
    ctx.arc((x + 0.5) * gs, (y + 0.5) * gs, gs * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
 
// Returns index of the vertex under the mouse, or -1
function hitTestCircle(mx, my, vertices, gs) {
  const r2 = (gs * 0.5) * (gs * 0.5);
  let best = -1, bestD2 = r2;
  vertices.forEach(([vx, vy], i) => {
    const dx = (vx + 0.5) * gs - mx;          // everything in canvas pixels
    const dy = (vy + 0.5) * gs - my;
    const d2 = dx * dx + dy * dy;
    if (d2 <= bestD2) { best = i; bestD2 = d2; }
  });
  return best;
}
 
function render({ model, el }) {
  // Set up the widget surroundings and canvas
  const container = document.createElement("div");
  container.className = "rasterizer-container";
 
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
 
  const controls = createControls(model.get("animate"));
  container.append(canvas, controls.root);
  el.appendChild(container);
 
  const w = model.get("width");
  const h = model.get("height");
  const gs = model.get("grid_size");
 
  let currentStep = 0; // current step of algorithm
  let timer = null; // timer for animation
  let isDragging = false; // dragging a point flag
  let currentVertIndex = -1;
 
  // Helper function that updates the slider element
  function updateSlider() {
    const steps = model.get("steps") || [];
    const max = Math.max(0, steps.length - 1);
    controls.slider.max = max;
    currentStep = Math.min(currentStep, max);
    controls.slider.value = currentStep;
  }
 
  /**
   * Main draw function
   * In this order: clears canvas, draws "pixels", 
   *    draws lines, draws grid, draws vertices
   */
  function draw() {
    const vertices = model.get("vertices") || [];
    const steps = model.get("steps") || [];
 
    canvas.width = w * gs;
    canvas.height = h * gs;
 
    // Clear the canvas
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
 
    // Current algorithm step
    const step = steps[currentStep];
    if (step) {
      drawPixels(ctx, step.pixels, gs);
      drawLines(ctx, step.lines, gs);
    }
 
    drawGrid(ctx, w, h, gs);
    drawVertices(ctx, vertices, gs);
  }
 
  /**
   * Stops and resets timer that runs animation
   */
  function stopAnimation() {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }


  /**
   * Goes through all steps of algorithm and draws each one within a duration
   */
  function play(duration = 700) {
    stopAnimation();
    const animate = model.get("animate");
    const max = parseInt(controls.slider.max, 10);

    if (!animate) { // not animating, skipping to last step
      currentStep = max;
      controls.slider.value = max;
      draw();
      return;
    }

    // reset current step and slider
    currentStep = 0;
    controls.slider.value = currentStep;
    draw();
    if (max === 0) return;

    const delay = duration / max;  // total time spread across all steps

    timer = setInterval(() => {
      currentStep++;
      controls.slider.value = currentStep;
      draw();
      if (currentStep >= max) stopAnimation();
    }, delay);
  } 
 
  /** Callbacks **/
  canvas.addEventListener("mousedown", (event) => {
    const rect = canvas.getBoundingClientRect();
    const mx = event.clientX - rect.left;
    const my = event.clientY - rect.top;
 
    const vertices = model.get("vertices") || [];
    currentVertIndex = hitTestCircle(mx, my, vertices, gs);
    isDragging = currentVertIndex >= 0;
  });
 
  // 
  canvas.addEventListener("mousemove", (event) => {
    if (!isDragging) return;
 
    const rect = canvas.getBoundingClientRect();
    const mx = event.clientX - rect.left;
    const my = event.clientY - rect.top;
 
    let vx = mx / gs - 0.5;
    let vy = my / gs - 0.5;
    vx = Math.min(w - 0.5, Math.max(-0.5, vx));
    vy = Math.min(h - 0.5, Math.max(-0.5, vy));
 
    const vertices = model.get("vertices") || [];
    const next = vertices.map((v, i) => (i === currentVertIndex ? [vx, vy] : v));
    model.set("vertices", next);
    model.save_changes();
  });

  // Redraw when moving the slider
  controls.slider.addEventListener("input", () => {
    currentStep = parseInt(controls.slider.value, 10);
    draw();
  });
 
  // Redraw when changing step using buttons
  controls.prev.addEventListener("click", () => {
    if (currentStep > 0) {
      currentStep--;
      controls.slider.value = currentStep;
      draw();
    }
  });
 
  controls.next.addEventListener("click", () => {
    const max = parseInt(controls.slider.max, 10);
    if (currentStep < max) {
      currentStep++;
      controls.slider.value = currentStep;
      draw();
    }
  });
 
  // Cancel point dragging
  window.addEventListener("mouseup", () => {
    isDragging = false;
    currentVertIndex = -1;
  });
  
  // Redraw when output of algorithm changes
  model.on("change:steps", () => {
    updateSlider();
    play();
  });
 
  model.on("change:vertices", draw);
 
  // Animate checkbox behavior
  controls.animate.addEventListener("change", () => {
    model.set("animate", controls.animate.checked);
    model.save_changes();
  });
 
  model.on("change:animate", () => {
    controls.animate.checked = model.get("animate");
    play();
  });
 
  updateSlider();
  play();
}
 
export default { render };
 