export const el = (id) => document.getElementById(id);
export const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export const icon = (name) =>
  '<i aria-hidden="true" style="--icon:url(/icons/' + name + '.svg)"></i>';
export function modal(content) {
  const m = el("modal");
  m.innerHTML =
    '<button aria-label="Close" class="close" data-act="close">' +
    icon("x") +
    "</button>" +
    content;
  m.showModal();
  m.scrollTop = 0;
}
export const close = () => el("modal").close();
let timer;
export function notify(text) {
  el("toast").textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => (el("toast").textContent = ""), 3800);
}
export async function api(action, data = {}) {
  const response = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...data }),
  });
  const body = await response.json();
  if (!response.ok) throw Error(body.error);
  return body;
}
export function bind(handler) {
  document.addEventListener("click", async (e) => {
    const button = e.target.closest("[data-act]");
    if (!button || button.disabled) return;
    const { act, id } = button.dataset;
    if (act === "close") return close();
    button.disabled = true;
    try {
      await handler(act, id, button);
    } catch (e) {
      const feedback = document.querySelector("dialog[open] [role=alert]");
      if (feedback) feedback.textContent = e.message;
      else notify(e.message);
    } finally {
      button.disabled = false;
    }
  });
}
