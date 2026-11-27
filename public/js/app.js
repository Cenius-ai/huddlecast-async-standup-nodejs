'use strict';

/**
 * Progressive enhancement for Huddlecast.
 *
 * Everything here is optional comfort on top of a server-rendered form: no
 * script is required to sign in, save a standup, claim a blocker or change
 * settings. All of it is external so the CSP can stay at `script-src 'self'`.
 */

(function () {
  /** Disable the submit control while a POST is in flight, and never post twice. */
  function guardForm(form) {
    if (form.dataset.busyForm === 'off') return;
    form.addEventListener('submit', function (event) {
      if (form.dataset.submitting === 'true') {
        event.preventDefault();
        return;
      }
      form.dataset.submitting = 'true';
      const button = form.querySelector('button[type="submit"]');
      if (button) {
        const busyLabel = button.getAttribute('data-busy-label');
        if (busyLabel) {
          button.dataset.idleLabel = button.textContent.trim();
          button.textContent = busyLabel;
        }
        button.disabled = true;
        button.setAttribute('aria-busy', 'true');
      }
      // A server-rendered response replaces the page; if the browser restores a
      // page from cache, re-enable so the form is usable again.
      window.setTimeout(function () {
        form.dataset.submitting = 'false';
      }, 8000);
    });
  }

  function setUpPasswordToggle() {
    const toggle = document.querySelector('[data-toggle-password]');
    const input = document.getElementById('password');
    if (!toggle || !input) return;
    toggle.addEventListener('click', function () {
      const showing = input.getAttribute('type') === 'text';
      input.setAttribute('type', showing ? 'password' : 'text');
      toggle.textContent = showing ? 'Show' : 'Hide';
      toggle.setAttribute('aria-pressed', showing ? 'false' : 'true');
      input.focus();
    });
  }

  function setUpCopy() {
    document.querySelectorAll('[data-copy-demo]').forEach(function (button) {
      button.addEventListener('click', function () {
        const value = button.getAttribute('data-demo') || '';
        const done = function (label) {
          const original = 'Copy credentials';
          button.textContent = label;
          window.setTimeout(function () {
            button.textContent = original;
          }, 1800);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(value).then(function () {
            done('Copied');
          }).catch(function () {
            done('Select the text to copy');
          });
        } else {
          done('Demo: ' + value);
        }
      });
    });
  }

  function setUpFillDemo() {
    document.querySelectorAll('[data-fill-demo]').forEach(function (button) {
      button.addEventListener('click', function () {
        const email = document.getElementById('email');
        const password = document.getElementById('password');
        if (email) email.value = button.getAttribute('data-demo-email') || '';
        if (password) password.value = button.getAttribute('data-demo-password') || '';
        if (password) password.focus();
      });
    });
  }

  function init() {
    document.querySelectorAll('form').forEach(guardForm);
    setUpPasswordToggle();
    setUpCopy();
    setUpFillDemo();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
