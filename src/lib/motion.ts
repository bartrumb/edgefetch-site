// Starts and stops the motion of every <figure data-motion>. A figure moves only while it is on screen, the reader has
// not paused it, and the system does not ask for reduced motion. Without JavaScript the figures are still and complete.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

function setUp(figure: HTMLElement) {
  if (figure.dataset.ready) return;
  figure.dataset.ready = 'yes';
  const button = figure.querySelector<HTMLButtonElement>('.ef-motion-btn');
  const drawings = figure.querySelectorAll('svg.ef-moving');
  const steps = Array.from(figure.querySelectorAll<HTMLElement>('[data-step]'));
  let onScreen = false;
  let paused = false;
  let step = -1;
  let timer: number | undefined;

  const next = () => {
    step = (step + 1) % steps.length;
    steps.forEach((s, i) => s.classList.toggle('is-on', i === step));
  };
  const update = () => {
    const play = onScreen && !paused && !calm.matches;
    figure.classList.toggle('is-playing', play);
    drawings.forEach((d) => (play ? (d as SVGSVGElement).unpauseAnimations() : (d as SVGSVGElement).pauseAnimations()));
    window.clearInterval(timer);
    if (play && steps.length) {
      if (step < 0) next();
      timer = window.setInterval(next, 1800);
    }
    if (calm.matches) steps.forEach((s) => s.classList.remove('is-on'));
    if (button) {
      button.hidden = calm.matches;
      button.textContent = paused ? 'Play' : 'Pause';
    }
  };
  button?.addEventListener('click', () => {
    paused = !paused;
    update();
  });
  calm.addEventListener('change', update);
  new IntersectionObserver(
    (entries) => {
      onScreen = entries[entries.length - 1]!.isIntersecting;
      update();
    },
    { threshold: 0.15 },
  ).observe(figure);
  update();
}

document.querySelectorAll<HTMLElement>('figure[data-motion]').forEach(setUp);
