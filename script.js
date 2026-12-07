const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const compactHeader = window.matchMedia("(max-width: 1199px)");

const cotonouTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Porto-Novo",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const frenchDays = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const closingHours = [23, null, 25, 25, 25, 25, 26];
const openingHour = 9;

function openingStatus(date) {
  const localTime = Object.fromEntries(cotonouTime.formatToParts(date).map(({ type, value }) => [type, value]));
  const day = weekdays.indexOf(localTime.weekday);
  const hour = Number(localTime.hour) + Number(localTime.minute) / 60;
  const previousClosing = closingHours[(day + weekdays.length - 1) % weekdays.length];
  const currentClosing = closingHours[day];

  if (previousClosing > 24 && hour < previousClosing - 24) {
    return { open: true, label: `Ouvert · jusqu’à ${previousClosing - 24} h` };
  }

  if (currentClosing !== null && hour >= openingHour && hour < currentClosing) {
    return { open: true, label: `Ouvert · jusqu’à ${currentClosing % 24} h` };
  }

  if (currentClosing !== null && hour < openingHour) {
    return { open: false, label: `Fermé · ouvre à ${openingHour} h` };
  }

  let nextDay = (day + 1) % weekdays.length;
  while (closingHours[nextDay] === null) nextDay = (nextDay + 1) % weekdays.length;
  return { open: false, label: `Fermé · réouvre ${frenchDays[nextDay]} à ${openingHour} h` };
}

const statusLabel = document.querySelector("#opening-label");
if (statusLabel) {
  const refreshOpeningStatus = () => {
    const status = openingStatus(new Date());
    statusLabel.parentElement.dataset.open = String(status.open);
    if (statusLabel.textContent !== status.label) statusLabel.textContent = status.label;
  };

  refreshOpeningStatus();
  window.setInterval(refreshOpeningStatus, 30_000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshOpeningStatus();
  });
}

const mobileMenu = document.querySelector(".mobile-menu");
if (mobileMenu) {
  const summary = mobileMenu.querySelector("summary");

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && mobileMenu.open) {
      const returnFocus = mobileMenu.contains(document.activeElement);
      mobileMenu.open = false;
      if (returnFocus) summary.focus();
    }
  });

  document.addEventListener("click", (event) => {
    if (mobileMenu.open && !mobileMenu.contains(event.target)) mobileMenu.open = false;
  });

  mobileMenu.querySelector("nav").addEventListener("click", (event) => {
    if (event.target.closest("a")) mobileMenu.open = false;
  });

  compactHeader.addEventListener("change", (event) => {
    if (!event.matches) mobileMenu.open = false;
  });
}

function setupCarousel(signatureList) {
  const controls = document.querySelector(".signature-controls");
  const previous = controls.querySelector('[data-scroll-by="-1"]');
  const next = controls.querySelector('[data-scroll-by="1"]');
  const pause = controls.querySelector("[data-carousel-pause]");
  const cards = Array.from(signatureList.children);
  const count = cards.length;
  let slides = cards;
  let copies = [];
  let inView = false;
  let hovered = false;
  let paused = false;
  let frame = 0;
  let timer = 0;
  let settleTimer = 0;
  let drag;

  const isLooping = () => signatureList.classList.contains("is-carousel");
  const scrollLimit = () => signatureList.scrollWidth - signatureList.clientWidth;

  function centeredPosition(slide) {
    return slide.offsetLeft + (slide.offsetWidth - signatureList.clientWidth) / 2;
  }

  function closestSlide() {
    const position = signatureList.scrollLeft;
    return slides.reduce((closest, slide, index) => (
      Math.abs(centeredPosition(slide) - position) < Math.abs(centeredPosition(slides[closest]) - position)
        ? index : closest
    ), 0);
  }

  function updateScale() {
    const distancePerSlide = slides[1].offsetLeft - slides[0].offsetLeft;
    const sideScale = Number(getComputedStyle(signatureList).getPropertyValue("--slide-neighbor-scale"));
    const position = signatureList.scrollLeft;
    const firstCenter = centeredPosition(slides[0]);
    for (const [index, slide] of slides.entries()) {
      const distance = Math.min(1, Math.abs(firstCenter + index * distancePerSlide - position) / distancePerSlide);
      slide.style.setProperty("--slide-scale", String(1 - (1 - sideScale) * distance));
    }
  }

  function originalIndex(index) {
    return count + ((index % count) + count) % count;
  }

  function jumpTo(index) {
    signatureList.classList.add("is-positioning");
    signatureList.scrollLeft = centeredPosition(slides[index]);
    signatureList.classList.remove("is-positioning");
    updateScale();
  }

  function schedule() {
    clearTimeout(timer);
    if (!isLooping() || !inView || hovered || paused || drag || document.hidden) return;
    if (controls.contains(document.activeElement) || document.activeElement === signatureList) return;
    timer = window.setTimeout(() => {
      slideTo(closestSlide() + 1);
      schedule();
    }, 2400);
  }

  function stopSlide() {
    cancelAnimationFrame(frame);
    frame = 0;
    signatureList.classList.remove("is-positioning");
  }

  function slideTo(index) {
    stopSlide();
    clearTimeout(settleTimer);
    const targetIndex = Math.max(0, Math.min(index, slides.length - 1));
    const target = centeredPosition(slides[targetIndex]);
    const start = signatureList.scrollLeft;
    const startTime = performance.now();
    const slow = -20 + Math.sqrt(200);
    const fast = -20 - Math.sqrt(200);
    signatureList.classList.add("is-positioning");

    function advance(now) {
      const seconds = (now - startTime) / 1000;
      const remainder = (fast * Math.exp(slow * seconds) - slow * Math.exp(fast * seconds)) / (fast - slow);
      signatureList.scrollLeft = target + (start - target) * remainder;
      updateScale();
      if (seconds < 1.3 && Math.abs((start - target) * remainder) > 0.4) {
        frame = requestAnimationFrame(advance);
      } else {
        frame = 0;
        jumpTo(originalIndex(targetIndex));
      }
    }

    frame = requestAnimationFrame(advance);
  }

  function updateControls() {
    const limit = scrollLimit();
    const looping = isLooping();
    controls.hidden = !looping && limit <= 1;
    pause.hidden = !looping;
    if (controls.hidden) signatureList.removeAttribute("tabindex");
    else signatureList.tabIndex = 0;

    previous.disabled = !looping && signatureList.scrollLeft <= 1;
    next.disabled = !looping && signatureList.scrollLeft >= limit - 1;
  }

  function scrollToCard(direction) {
    if (isLooping()) {
      slideTo(closestSlide() + direction);
      schedule();
      return;
    }

    const offsets = cards.map((card) => card.offsetLeft - cards[0].offsetLeft);
    const position = signatureList.scrollLeft;
    const limit = scrollLimit();
    const target = direction > 0
      ? (offsets.find((offset) => offset > position + 4) ?? limit)
      : (offsets.filter((offset) => offset < position - 4).pop() ?? 0);

    signatureList.scrollLeft = Math.min(target, limit);
  }

  function copyCards() {
    return cards.map((card) => {
      const copy = card.cloneNode(true);
      copy.setAttribute("aria-hidden", "true");
      copy.inert = true;
      return copy;
    });
  }

  function applyMotionPreference() {
    stopSlide();
    clearTimeout(settleTimer);
    drag = undefined;
    signatureList.classList.remove("is-dragging");
    if (reducedMotion.matches) {
      signatureList.classList.remove("is-carousel");
      for (const copy of copies) copy.remove();
      copies = [];
      slides = cards;
      signatureList.scrollLeft = 0;
    } else if (!isLooping()) {
      const before = copyCards();
      const after = copyCards();
      signatureList.prepend(...before);
      signatureList.append(...after);
      copies = [...before, ...after];
      slides = [...before, ...cards, ...after];
      signatureList.classList.add("is-carousel");
      jumpTo(count);
    }
    updateControls();
    schedule();
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      schedule();
    }).observe(signatureList);
  }

  signatureList.addEventListener("pointerenter", (event) => {
    hovered = event.pointerType === "mouse" && !window.matchMedia("(max-width: 809px)").matches;
    schedule();
  });

  signatureList.addEventListener("pointerleave", () => {
    hovered = false;
    schedule();
  });

  signatureList.addEventListener("pointerdown", (event) => {
    if (!isLooping() || !event.isPrimary || event.button !== 0) return;
    stopSlide();
    clearTimeout(settleTimer);
    drag = {
      pointer: event.pointerId, x: event.clientX, y: event.clientY, position: signatureList.scrollLeft,
      index: closestSlide(), lastX: event.clientX, time: event.timeStamp, velocity: 0, locked: false,
    };
    schedule();
  });

  window.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.locked) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        drag = undefined;
        schedule();
        return;
      }
      drag.locked = true;
      signatureList.setPointerCapture(event.pointerId);
      signatureList.classList.add("is-positioning", "is-dragging");
    }
    const milliseconds = event.timeStamp - drag.time;
    if (milliseconds > 0) drag.velocity = (event.clientX - drag.lastX) * 1000 / milliseconds;
    drag.lastX = event.clientX;
    drag.time = event.timeStamp;
    signatureList.scrollLeft = drag.position - dx;
    updateScale();
  }, { passive: true });

  function finishDrag(event) {
    if (!drag || event.pointerId !== drag.pointer) return;
    const release = drag;
    drag = undefined;
    signatureList.classList.remove("is-dragging");
    if (release.locked) {
      const displacement = event.clientX - release.x;
      const velocity = event.timeStamp - release.time < 100 ? release.velocity : 0;
      const itemWidth = cards[0].offsetWidth;
      const fast = Math.abs(velocity) > 200;
      const travel = fast ? velocity : displacement;
      const steps = event.type === "pointercancel" || (!fast && Math.abs(displacement) <= itemWidth / 2)
        ? 0 : Math.max(1, Math.round(Math.abs(displacement) / itemWidth));
      slideTo(release.index - Math.sign(travel) * steps);
    }
    schedule();
  }

  window.addEventListener("pointerup", finishDrag);
  window.addEventListener("pointercancel", finishDrag);
  previous.addEventListener("click", () => scrollToCard(-1));
  next.addEventListener("click", () => scrollToCard(1));
  pause.addEventListener("click", () => {
    paused = !paused;
    pause.textContent = paused ? "▶" : "Ⅱ";
    pause.setAttribute("aria-label", paused ? "Reprendre le défilement" : "Mettre le défilement en pause");
    schedule();
  });

  signatureList.addEventListener("scroll", () => {
    if (!isLooping()) {
      updateControls();
      return;
    }
    if (frame || drag) return;
    updateScale();
    clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => {
      const index = closestSlide();
      const original = originalIndex(index);
      if (index !== original) jumpTo(original);
    }, 150);
  }, { passive: true });

  for (const region of [signatureList, controls]) {
    region.addEventListener("focusin", schedule);
    region.addEventListener("focusout", () => window.setTimeout(schedule, 0));
  }
  document.addEventListener("visibilitychange", schedule);
  reducedMotion.addEventListener("change", applyMotionPreference);
  window.addEventListener("resize", () => {
    if (isLooping()) {
      stopSlide();
      jumpTo(originalIndex(closestSlide()));
    }
    updateControls();
    schedule();
  });
  applyMotionPreference();
}

function splitHeading(heading) {
  const label = Array.from(heading.childNodes, (node) => node.textContent.trim()).filter(Boolean).join(" ");
  heading.setAttribute("aria-label", label);
  const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);

  let index = 0;
  for (const node of textNodes) {
    const fragment = document.createDocumentFragment();
    for (const token of node.textContent.match(/\s+|\S+/g) ?? []) {
      if (!token.trim()) {
        fragment.append(token);
        continue;
      }
      const word = document.createElement("span");
      word.className = "motion-word";
      word.style.setProperty("--word-delay", `${400 + index * 200}ms`);
      word.textContent = token;
      fragment.append(word);
      index++;
    }
    node.replaceWith(fragment);
  }
}

function setupScrollMotion() {
  const largeScreen = window.matchMedia("(min-width: 810px)");
  const hero = document.querySelector(".hero");
  const room = document.querySelector(".room");
  const visit = document.querySelector(".visit");
  const tracks = [
    { layer: hero.querySelector(".hero__motion"), property: "--hero-scroll-x", stiffness: 200 },
    { layer: room.querySelector(".room__photo"), property: "--room-scroll-y", stiffness: 300 },
    { layer: visit, property: "--visit-scroll-y", stiffness: 500 },
  ].map((track) => {
    const drift = Math.sqrt(900 - track.stiffness);
    return { ...track, slow: -30 + drift, fast: -30 - drift, position: 0, velocity: 0, target: 0 };
  });
  const [heroMotion, roomMotion, visitMotion] = tracks;
  let frame = 0;
  let previousTime = 0;
  let geometryChanged = false;

  const clampProgress = (value) => Math.min(1, Math.max(0, value));

  function measureTargets() {
    const midpoint = window.innerHeight / 2;
    const heroBounds = hero.getBoundingClientRect();
    const roomBounds = room.getBoundingClientRect();
    const visitBounds = visit.getBoundingClientRect();
    const progress = (bounds) => clampProgress((midpoint - bounds.top) / Math.max(1, bounds.height));
    const pan = largeScreen.matches ? 200 : 150;

    // The hero begins at its resting pose at the top of the page. The other
    // effects run as the center of the viewport crosses their section.
    const heroDistance = Math.max(1, heroBounds.bottom + window.scrollY - midpoint);
    heroMotion.target = 450 * clampProgress(window.scrollY / heroDistance);
    roomMotion.target = largeScreen.matches ? -120 * progress(roomBounds) : 0;
    visitMotion.target = pan * (2 * progress(visitBounds) - 1);
  }

  function paint(track) {
    track.layer.style.setProperty(track.property, `${track.position.toFixed(2)}px`);
  }

  function advance(time) {
    if (geometryChanged) {
      measureTargets();
      geometryChanged = false;
    }

    const elapsed = Math.max(0, Math.min((time - previousTime) / 1000, .1));
    previousTime = time;
    let moving = false;
    for (const track of tracks) {
      const displacement = track.position - track.target;
      if (Math.abs(displacement) < .05 && Math.abs(track.velocity) < .5) {
        track.velocity = 0;
        if (displacement !== 0) {
          track.position = track.target;
          paint(track);
        }
        continue;
      }

      // Mass 1, damping 60. Retain velocity when the scroll changes direction.
      const slow = (track.velocity - track.fast * displacement) / (track.slow - track.fast);
      const fast = displacement - slow;
      const slowTerm = slow * Math.exp(track.slow * elapsed);
      const fastTerm = fast * Math.exp(track.fast * elapsed);
      track.position = track.target + slowTerm + fastTerm;
      track.velocity = track.slow * slowTerm + track.fast * fastTerm;
      paint(track);
      moving = true;
    }

    frame = moving ? requestAnimationFrame(advance) : 0;
  }

  function queueMotion() {
    if (reducedMotion.matches) return;
    geometryChanged = true;
    if (frame) return;
    previousTime = performance.now();
    frame = requestAnimationFrame(advance);
  }

  function syncMotion() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (reducedMotion.matches) return;
    measureTargets();
    for (const track of tracks) {
      track.position = track.target;
      track.velocity = 0;
      paint(track);
    }
  }

  window.addEventListener("scroll", queueMotion, { passive: true });
  window.addEventListener("resize", queueMotion);
  window.addEventListener("pageshow", syncMotion);
  document.fonts?.ready.then(queueMotion);
  reducedMotion.addEventListener("change", syncMotion);
  syncMotion();
}

function setupReveals() {
  document.documentElement.classList.add("has-motion");
  if (!("IntersectionObserver" in window)) return;

  const onceVisible = (targets, threshold, pending, entered) => {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.intersectionRatio < threshold) continue;
        entry.target.classList.remove(pending);
        if (entered) entry.target.classList.add(entered);
        observer.unobserve(entry.target);
      }
    }, { threshold });

    for (const target of targets) {
      target.classList.add(pending);
      observer.observe(target);
    }
  };

  document.querySelectorAll('[data-enter="words"]').forEach(splitHeading);
  onceVisible(document.querySelectorAll('[data-enter="chip"]'), 0, "is-waiting", "has-entered");
  onceVisible(document.querySelectorAll('[data-enter]:not([data-enter="chip"])'), .5, "is-waiting", "has-entered");

  const seen = new WeakSet();
  const mediaObserver = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      if (intersectionRatio >= .5) {
        target.classList.remove("photo-pending", "media-replay-pending");
        seen.add(target);
      } else if (!isIntersecting && seen.has(target)) {
        const pending = target === signatureList ? "media-replay-pending" : "photo-pending";
        target.classList.add(pending);
      }
    }
  }, { threshold: [0, .5] });

  for (const media of document.querySelectorAll('.signature-list, [data-photo-reveal="room"]')) {
    media.classList.add("photo-pending");
    mediaObserver.observe(media);
  }
}

const signatureList = document.querySelector(".signature-list");
if (signatureList) {
  setupCarousel(signatureList);
  setupScrollMotion();
  if (!reducedMotion.matches) setupReveals();
  reducedMotion.addEventListener("change", (event) => {
    if (!event.matches && !document.documentElement.classList.contains("has-motion")) setupReveals();
  });
}
