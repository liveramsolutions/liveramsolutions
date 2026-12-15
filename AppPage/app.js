const starsContainer = document.querySelector(".stars");

function createStar() {
  const star = document.createElement("div");
  star.classList.add("star");

  star.style.top = Math.random() * 100 + "%";
  star.style.left = Math.random() * 100 + "%";

  const size = Math.random() * 3 + 2;
  star.style.width = size + "px";
  star.style.height = size + "px";

  const colors = ["#ffffff", "#ffe066", "#99ccff", "#ff99ff", "#aaffaa"];
  const chosenColor = colors[Math.floor(Math.random() * colors.length)];
  star.style.background = chosenColor;
  star.style.color = chosenColor;

  const duration = Math.random() * 5 + 3;
  const delay = Math.random() * 5;
  star.style.animationDuration = duration + "s";
  star.style.animationDelay = delay + "s";

  starsContainer.appendChild(star);

  setTimeout(
    () => {
      star.remove();
    },
    (duration + delay) * 1000,
  );
}

setInterval(() => {
  if (!document.hidden) createStar();
}, 150);

function shootingStar() {
  if (document.hidden) {
    setTimeout(shootingStar, 2000);
    return;
  }

  const w = starsContainer.clientWidth;
  const h = starsContainer.clientHeight;
  const edge = Math.floor(Math.random() * 4);
  const inset = 0.02 + Math.random() * 0.06;
  let sx, sy, tx, ty;

  if (edge === 0) {
    sx = Math.random() * w; sy = h * inset;
    tx = Math.random() * w; ty = h;
  } else if (edge === 1) {
    sx = Math.random() * w; sy = h * (1 - inset);
    tx = Math.random() * w; ty = 0;
  } else if (edge === 2) {
    sx = w * inset; sy = Math.random() * h;
    tx = w; ty = Math.random() * h;
  } else {
    sx = w * (1 - inset); sy = Math.random() * h;
    tx = 0; ty = Math.random() * h;
  }

  const fraction = 0.75 + Math.random() * 0.15;
  const dx = (tx - sx) * fraction;
  const dy = (ty - sy) * fraction;
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;

  const el = document.createElement('div');
  el.className = 'shooting-star';
  el.style.left = sx + 'px';
  el.style.top = sy + 'px';
  starsContainer.appendChild(el);

const anim = el.animate([
  { transform: `translate(0, 0) rotate(${angle}deg) scaleX(0.04)`, opacity: 0, offset: 0 },
  { opacity: 1, offset: 0.15 },
  { transform: `translate(${dx * 0.5}px, ${dy * 0.5}px) rotate(${angle}deg) scaleX(1)`, opacity: 1, offset: 0.5 },
  { opacity: 1, offset: 0.7 },
  { transform: `translate(${dx}px, ${dy}px) rotate(${angle}deg) scaleX(1)`, opacity: 0, offset: 1 }
], { duration: 5000 + Math.random() * 1000, easing: 'ease-in' });

  anim.onfinish = () => {
    el.remove();
    setTimeout(shootingStar, 2000 + Math.random() * 6000);
  };
}
setTimeout(shootingStar, 4000 + Math.random() * 6000);

const types = new URLSearchParams(location.search).get("type")?.split(",");
if (types) {
  document.querySelectorAll(".card-link").forEach((link) => {
    if (!link.dataset.type.split(" ").some((t) => types.includes(t))) link.style.display = "none";
  });
}
