const floatingNavLinks = [...document.querySelectorAll('.floating-nav a')];
const floatingSections = floatingNavLinks
  .map((link) => document.querySelector(link.getAttribute('href')))
  .filter(Boolean);

function setActiveSection(sectionId) {
  floatingNavLinks.forEach((link) => {
    const isActive = link.getAttribute('href') === `#${sectionId}`;
    if (isActive) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
}

floatingNavLinks.forEach((link) => {
  link.addEventListener('click', () => {
    const target = link.getAttribute('href')?.slice(1);
    if (target) setActiveSection(target);
  });
});

if ('IntersectionObserver' in window && floatingSections.length) {
  const sectionObserver = new IntersectionObserver((entries) => {
    const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (visible) setActiveSection(visible.target.id);
  }, { rootMargin: '-20% 0px -60% 0px', threshold: [0, .25, .5, .75, 1] });
  floatingSections.forEach((section) => sectionObserver.observe(section));
} else if (floatingSections[0]) {
  setActiveSection(floatingSections[0].id);
}
