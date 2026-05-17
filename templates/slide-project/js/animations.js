/**
 * animations.js — GSAP initialization helper with common slide animation presets.
 *
 * This file hooks into reveal.js slide change events and applies GSAP animations
 * to slide elements using data attributes.
 */

(function () {
  'use strict';

  // Wait for both Reveal and GSAP to be available
  function init() {
    if (typeof Reveal === 'undefined' || typeof gsap === 'undefined') {
      setTimeout(init, 100);
      return;
    }

    // Preset animation definitions
    const presets = {
      'fade-up': (el) => gsap.from(el, { opacity: 0, y: 40, duration: 0.8, ease: 'power2.out' }),
      'fade-down': (el) => gsap.from(el, { opacity: 0, y: -40, duration: 0.8, ease: 'power2.out' }),
      'fade-left': (el) => gsap.from(el, { opacity: 0, x: -60, duration: 0.8, ease: 'power2.out' }),
      'fade-right': (el) => gsap.from(el, { opacity: 0, x: 60, duration: 0.8, ease: 'power2.out' }),
      'scale-in': (el) => gsap.from(el, { opacity: 0, scale: 0.8, duration: 0.8, ease: 'back.out(1.7)' }),
      'blur-in': (el) => gsap.from(el, { opacity: 0, filter: 'blur(10px)', duration: 1, ease: 'power2.out' }),
    };

    function animateSlide(slide) {
      const elements = slide.querySelectorAll('[data-animate]');
      elements.forEach((el, index) => {
        const presetName = el.getAttribute('data-animate');
        const delay = parseFloat(el.getAttribute('data-delay')) || index * 0.15;
        const preset = presets[presetName] || presets['fade-up'];

        // Reset element state before animating
        gsap.set(el, { clearProps: 'all' });

        const tween = preset(el);
        if (tween && typeof tween.delay === 'function') {
          tween.delay(delay);
        }
      });
    }

    Reveal.on('slidechanged', (event) => {
      if (event.currentSlide) {
        animateSlide(event.currentSlide);
      }
    });

    // Also animate the first slide on load
    Reveal.on('ready', (event) => {
      if (event.currentSlide) {
        animateSlide(event.currentSlide);
      }
    });

    console.log('[animations.js] GSAP animations initialized');
  }

  init();
})();
