"use strict";
for (const btn of document.querySelectorAll("[data-n]")) {
  btn.onclick = () => document.getElementById("case-" + btn.dataset.n).showModal();
}
for (const btn of document.querySelectorAll(".close")) {
  btn.onclick = () => btn.closest("dialog").close();
}
