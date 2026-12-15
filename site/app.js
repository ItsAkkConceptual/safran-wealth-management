'use strict';

document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.querySelector('.nav-links');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const isOpen = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(isOpen));
    });
  }

  const pendingBanner = document.getElementById('pending-banner');
  if (pendingBanner && new URLSearchParams(window.location.search).get('status') === 'pending') {
    pendingBanner.style.display = 'block';
  }
});
