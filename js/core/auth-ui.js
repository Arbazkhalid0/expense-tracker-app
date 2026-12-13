/* Lightweight account dialog for Supabase email/password authentication. */
(function () {
  "use strict";
  function el(tag, attrs, text) {
    const node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(k => node.setAttribute(k, attrs[k]));
    if (text) node.textContent = text;
    return node;
  }
  function init() {
    const actions = document.querySelector(".topbar-actions");
    if (!actions || document.getElementById("myKhataAccountBtn")) return;
    const accountBtn = el("button", { id: "myKhataAccountBtn", type: "button", class: "icon-chip-btn mk-account-btn" }, "👤 Sign in");
    actions.insertBefore(accountBtn, actions.firstChild);

    const backdrop = el("div", { id: "mkAuthBackdrop", class: "mk-auth-backdrop", role: "dialog", "aria-modal": "true", "aria-labelledby": "mkAuthTitle", hidden: "hidden" });
    const panel = el("div", { class: "mk-auth-panel" });
    const head = el("div", { class: "mk-auth-head" });
    const heading = el("div", {});
    heading.append(el("h2", { id: "mkAuthTitle" }, "My Khata Account"), el("p", { id: "mkAuthSubtitle" }, "Sign in to your account or create a new one."));
    const close = el("button", { type: "button", class: "close-x", "aria-label": "Close" }, "✕");
    head.append(heading, close);
    const status = el("p", { id: "mkAuthStatus", class: "mk-auth-status", "aria-live": "polite" });
    const form = el("form", { id: "mkAuthForm" });
    const nameWrap = el("label", { class: "mk-auth-field", id: "mkNameWrap" }); nameWrap.append(el("span", {}, "Full name"));
    const name = el("input", { id: "mkAuthName", type: "text", autocomplete: "name", placeholder: "Your name" }); nameWrap.append(name);
    const emailWrap = el("label", { class: "mk-auth-field" }); emailWrap.append(el("span", {}, "Email address"));
    const email = el("input", { id: "mkAuthEmail", type: "email", autocomplete: "email", required: "required", placeholder: "you@example.com" }); emailWrap.append(email);
    const passWrap = el("label", { class: "mk-auth-field", id: "mkPassWrap" }); passWrap.append(el("span", {}, "Password"));
    const pass = el("input", { id: "mkAuthPassword", type: "password", autocomplete: "current-password", minlength: "8", placeholder: "At least 8 characters" }); passWrap.append(pass);
    const submit = el("button", { type: "submit", class: "primary-btn full-btn", id: "mkAuthSubmit" }, "Sign in");
    const links = el("div", { class: "mk-auth-links" });
    const modeBtn = el("button", { type: "button", id: "mkAuthMode" }, "Create an account");
    const forgotBtn = el("button", { type: "button", id: "mkAuthForgot" }, "Forgot password?");
    links.append(modeBtn, forgotBtn);
    form.append(nameWrap, emailWrap, passWrap, submit, links);
    const note = el("p", { class: "mk-auth-note" }, "Account sign-in is connected. Your existing records remain stored locally on this device until Cloud Sync is set up in the next step.");
    panel.append(head, status, form, note); backdrop.append(panel); document.body.append(backdrop);

    let mode = "signin";
    function message(text, error) { status.textContent = text || ""; status.classList.toggle("is-error", !!error); }
    function setMode(next) {
      mode = next;
      const signup = mode === "signup";
      const reset = mode === "reset";
      nameWrap.hidden = !signup; passWrap.hidden = reset;
      pass.required = !reset;
      document.getElementById("mkAuthTitle").textContent = signup ? "Create your account" : reset ? "Reset password" : "Welcome back";
      document.getElementById("mkAuthSubtitle").textContent = signup ? "Register with your email address." : reset ? "We will email you a password reset link." : "Sign in with your email and password.";
      submit.textContent = signup ? "Create account" : reset ? "Send reset link" : "Sign in";
      modeBtn.textContent = signup ? "Already have an account? Sign in" : "Create an account";
      modeBtn.hidden = reset; forgotBtn.hidden = signup || reset;
      pass.autocomplete = signup ? "new-password" : "current-password";
      message("");
    }
    function open() { backdrop.hidden = false; setMode("signin"); }
    function closeDialog() { backdrop.hidden = true; message(""); }
    close.addEventListener("click", closeDialog);
    backdrop.addEventListener("click", e => { if (e.target === backdrop) closeDialog(); });
    accountBtn.addEventListener("click", open);
    modeBtn.addEventListener("click", () => setMode(mode === "signup" ? "signin" : "signup"));
    forgotBtn.addEventListener("click", () => setMode("reset"));
    form.addEventListener("submit", async e => {
      e.preventDefault(); submit.disabled = true; message("Please wait…");
      try {
        if (mode === "signup") {
          const result = await window.AppAuth.signUp({ name: name.value, email: email.value, password: pass.value });
          if (result.needsEmailConfirmation) message("Account created. Check your email and confirm your address before signing in.");
          else { message("Account created and signed in successfully."); accountBtn.textContent = "👤 Account"; }
        } else if (mode === "reset") {
          await window.AppAuthProvider.resetPassword(email.value.trim().toLowerCase());
          message("Password reset email sent. Check your inbox.");
        } else {
          await window.AppAuth.signIn(email.value, pass.value);
          accountBtn.textContent = "👤 Account";
          message("Signed in successfully.");
          window.setTimeout(closeDialog, 900);
        }
      } catch (err) { message(err && err.message ? err.message : "Authentication failed. Please try again.", true); }
      finally { submit.disabled = false; }
    });
    window.AppAuthProvider.getSession().then(session => {
      if (session && session.user) accountBtn.textContent = "👤 Account";
    }).catch(err => console.error("Supabase session check failed:", err));
    window.AppAuthProvider.onAuthStateChange((event, session) => {
      accountBtn.textContent = session && session.user ? "👤 Account" : "👤 Sign in";
      if (event === "SIGNED_OUT") message("You are signed out. Your local records have not been deleted.");
    });
    accountBtn.addEventListener("contextmenu", async e => {
      e.preventDefault();
      try { await window.AppAuthProvider.signOut(); message("Signed out successfully."); open(); }
      catch (err) { console.error(err); }
    });
    // Explicit sign-out action is available from the account dialog when a session exists.
    const signOut = el("button", { type: "button", class: "secondary-btn full-btn", id: "mkAuthSignOut" }, "Sign out");
    signOut.addEventListener("click", async () => {
      try { await window.AppAuthProvider.signOut(); accountBtn.textContent = "👤 Sign in"; message("Signed out. Local records remain on this device."); }
      catch (err) { message(err.message || "Could not sign out.", true); }
    });
    panel.insertBefore(signOut, note);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
