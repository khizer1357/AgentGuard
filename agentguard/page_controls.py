"""Discover a small set of UI controls in an already policy-checked page."""

import re

from playwright.sync_api import TimeoutError as PlaywrightTimeout

# Only these fixed descriptions can appear in IDs sent to the generator.
# Never send raw labels, selectors, typed values or page HTML.
_WORDS = {
    "todo": "todo", "task": "todo", "search": "search", "query": "search",
    "submit": "submit", "add": "add", "save": "save", "filter": "filter",
    "done": "todo", "complete": "complete", "clear": "clear",
    "cancel": "cancel", "next": "next", "previous": "previous",
    "apply": "apply", "reset": "reset", "title": "title", "item": "item",
    "product": "product", "quantity": "quantity", "message": "message",
}

_DISCOVER = r"""
() => {
  const result = [];
  const nodes = document.querySelectorAll(
    'input,textarea,button,[role="button"]'
  );
  for (const el of Array.from(nodes).slice(0, 250)) {
    if (result.length >= 60) break;
    if (el.closest('[hidden],[inert],[aria-hidden="true"],[aria-disabled="true"]')
        || el.matches(':disabled') || el.readOnly) continue;
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (!rect.width || !rect.height || style.visibility !== 'visible'
        || style.opacity === '0') continue;
    const tag = el.localName;
    if (tag === 'input' && !['text','search','button','submit','checkbox'].includes(el.type)) continue;
    const kind = el.type === 'checkbox' ? 'checkbox'
      : tag === 'button' || ['button','submit'].includes(el.type)
        || el.getAttribute('role') === 'button' ? 'button' : 'input';
    const hints = [el.id, el.className, el.getAttribute('name'), el.type,
      el.getAttribute('aria-label'), el.getAttribute('placeholder'),
      el.getAttribute('data-testid'), el.getAttribute('autocomplete'),
      kind === 'button' ? el.textContent : ''].join(' ').slice(0, 512);
    if (/password|secret|token|credit.card|one.time|cc.number|passcode|otp/i.test(hints)) continue;
    const options = [];
    if (el.id) options.push('#' + CSS.escape(el.id));
    for (const attr of ['data-testid','name']) {
      const value = el.getAttribute(attr);
      if (value) options.push(tag + '[' + attr + '=' + CSS.escape(value) + ']');
    }
    for (const c of el.classList) options.push(tag + '.' + CSS.escape(c));
    if (tag === 'input' && el.hasAttribute('type'))
      options.push('input[type=' + CSS.escape(el.type) + ']');
    options.push(tag);
    const selector = options.find(s => {
      if (s.length > 150 || !/^[a-zA-Z0-9_.#=\[\]-]+$/.test(s)) return false;
      const matches = document.querySelectorAll(s);
      return matches.length === 1 && matches[0] === el;
    });
    if (selector) result.push({kind, hints, selector});
  }
  return result;
}
"""


def discover_controls(page) -> dict[str, str]:
    """Read visible, uniquely addressable controls without clicking or typing."""
    try:
        page.wait_for_selector("input:visible, textarea:visible, button:visible, [role=button]:visible",
                               state="visible", timeout=3000)
    except PlaywrightTimeout:
        pass
    controls = {}
    for row in page.evaluate(_DISCOVER):
        tags = []
        for word in re.findall("[a-z]+", row["hints"].lower()):
            label = _WORDS.get(word)
            if label and label not in tags:
                tags.append(label)
        base = "_".join(tags[:2] + [row["kind"]])
        key = base
        suffix = 2
        while key in controls:
            key = f"{base}_{suffix}"
            suffix += 1
        controls[key] = row["selector"]
    return controls
