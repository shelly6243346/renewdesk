(function () {
  "use strict";

  var header = document.querySelector(".site-header");
  var toggle = document.getElementById("nav-toggle");
  var nav = document.getElementById("site-nav");

  function onScroll() {
    if (!header) return;
    header.classList.toggle("is-stuck", window.scrollY > 6);
  }

  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  function setNav(open) {
    if (!toggle || !nav) return;
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.textContent = open ? "Close" : "Menu";
  }

  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      setNav(!nav.classList.contains("is-open"));
    });
    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) setNav(false);
    });
  }

  var form = document.getElementById("waitlist-form");
  if (!form) return;

  var KEY = "renewdesk.waitlist.v1";
  var success = document.getElementById("waitlist-success");
  var successText = document.getElementById("waitlist-success-text");
  var savedNote = document.getElementById("waitlist-saved");
  var another = document.getElementById("waitlist-another");

  function readList() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return null;
    }
  }

  function writeList(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
      return true;
    } catch (err) {
      return false;
    }
  }

  function showSaved() {
    if (!savedNote) return;
    var list = readList();
    if (list === null) {
      savedNote.hidden = false;
      savedNote.textContent = "This browser blocked local storage, so a waitlist entry cannot be saved on this device.";
      return;
    }
    if (!list.length) {
      savedNote.hidden = true;
      savedNote.textContent = "";
      return;
    }
    var last = list[list.length - 1];
    savedNote.hidden = false;
    savedNote.textContent = list.length === 1
      ? "Saved on this browser only: " + last.name + " · " + last.email + " · " + last.agency + "."
      : list.length + " signups are saved on this browser only. Latest: " + last.name + " · " + last.agency + ".";
  }

  function fieldError(name, message) {
    var input = form.elements[name];
    var slot = document.getElementById("error-" + name);
    if (input) input.setAttribute("aria-invalid", message ? "true" : "false");
    if (slot) slot.textContent = message || "";
    return !message;
  }

  function validEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  showSaved();

  form.addEventListener("input", function (event) {
    var name = event.target.name;
    if (name) fieldError(name, "");
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var name = form.elements.name.value.trim().replace(/\s+/g, " ");
    var email = form.elements.email.value.trim();
    var agency = form.elements.agency.value.trim().replace(/\s+/g, " ");
    var size = form.elements.size.value;
    var sizeLabel = size ? form.elements.size.options[form.elements.size.selectedIndex].text : "";

    var ok = true;
    ok = fieldError("name", name.length >= 2 ? "" : "Enter your name.") && ok;
    ok = fieldError("email", !email ? "Enter a work email." : validEmail(email) ? "" : "Enter a valid email, such as you@agency.com.") && ok;
    ok = fieldError("agency", agency.length >= 2 ? "" : "Enter the agency name.") && ok;
    ok = fieldError("size", size ? "" : "Select the agency size.") && ok;
    if (!ok) {
      var firstInvalid = form.querySelector("[aria-invalid='true']");
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    var list = readList();
    if (list === null) {
      fieldError("email", "This browser blocked local storage, so the signup could not be saved.");
      return;
    }

    var key = email.toLowerCase();
    var existing = null;
    list.forEach(function (entry) {
      if (entry.email && entry.email.toLowerCase() === key) existing = entry;
    });

    var record = {
      name: name,
      email: email,
      agency: agency,
      size: sizeLabel,
      updatedAt: new Date().toISOString()
    };

    var updated = false;
    if (existing) {
      record.createdAt = existing.createdAt || record.updatedAt;
      Object.keys(record).forEach(function (prop) { existing[prop] = record[prop]; });
      updated = true;
    } else {
      record.createdAt = record.updatedAt;
      list.push(record);
    }

    if (!writeList(list)) {
      fieldError("email", "This browser blocked local storage, so the signup could not be saved.");
      return;
    }

    form.hidden = true;
    if (success && successText) {
      success.hidden = false;
      successText.textContent = updated
        ? "We updated " + email + " for " + agency + ". It stays in this browser only. Nothing was uploaded."
        : "We saved " + name + " (" + email + ") for " + agency + " in this browser only. Nothing was uploaded.";
    }
    showSaved();
  });

  if (another) {
    another.addEventListener("click", function () {
      form.reset();
      ["name", "email", "agency", "size"].forEach(function (name) { fieldError(name, ""); });
      form.hidden = false;
      if (success) success.hidden = true;
      var first = form.elements.name;
      if (first) first.focus();
    });
  }
})();
