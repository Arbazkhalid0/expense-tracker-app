/* My Khata — accessible Account & Profile dialog. Financial records remain on-device. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const make = (tag, attrs, value) => {
    const element = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([key, val]) => { if (val !== null && val !== undefined) element.setAttribute(key, val); });
    if (value !== undefined) element.textContent = value;
    return element;
  };
  const field = (labelText, id, type, placeholder, autocomplete, required) => {
    const wrap = make("label", { class: "mk-auth-field", for: id });
    wrap.append(make("span", {}, labelText));
    const input = make("input", { id, name: id, type, placeholder, autocomplete, required: required ? "required" : null });
    if (type === "password") input.minLength = 1;
    wrap.append(input);
    return { wrap, input };
  };

  function init() {
    const menu = $("overflowMenuList");
    const actions = document.querySelector(".topbar-actions");
    if ((!menu && !actions) || $("myKhataAccountBtn")) return;

    const accountButton = make("button", { id: "myKhataAccountBtn", type: "button", class: "icon-chip-btn mk-account-btn", "aria-haspopup": "dialog", "aria-controls": "mkAuthBackdrop" }, "👤 Sign in");
    if (menu) menu.appendChild(accountButton);
    else actions.insertBefore(accountButton, actions.firstChild);

    const overlay = make("div", { id: "mkAuthBackdrop", class: "mk-auth-backdrop", role: "dialog", "aria-modal": "true", "aria-labelledby": "mkAuthTitle", "aria-describedby": "mkAuthSubtitle", hidden: "hidden" });
    const panel = make("section", { class: "mk-auth-panel mk-account-panel", tabindex: "-1" });
    const header = make("div", { class: "mk-auth-head" });
    const heading = make("div");
    heading.append(make("h2", { id: "mkAuthTitle" }, "My Khata Account"), make("p", { id: "mkAuthSubtitle" }, "Sign in or create your account."));
    const closeButton = make("button", { type: "button", class: "close-x", "aria-label": "Close account dialog" }, "✕");
    header.append(heading, closeButton);
    const status = make("p", { id: "mkAuthStatus", class: "mk-auth-status", role: "status", "aria-live": "polite" });

    const authView = make("div", { id: "mkAuthView" });
    const authForm = make("form", { id: "mkAuthForm", novalidate: "novalidate" });
    const nameField = field("Full name", "mkAuthName", "text", "Your full name", "name", true);
    const emailField = field("Email address", "mkAuthEmail", "email", "you@example.com", "email", true);
    const passField = field("Password", "mkAuthPassword", "password", "At least 10 characters", "current-password", true);
    const submit = make("button", { type: "submit", class: "primary-btn full-btn", id: "mkAuthSubmit" }, "Sign in");
    const authLinks = make("div", { class: "mk-auth-links" });
    const modeButton = make("button", { type: "button", id: "mkAuthMode" }, "Create an account");
    const forgotButton = make("button", { type: "button", id: "mkAuthForgot" }, "Forgot password?");
    authLinks.append(modeButton, forgotButton);
    authForm.append(nameField.wrap, emailField.wrap, passField.wrap, submit, authLinks);
    authView.append(authForm);

    const profileView = make("div", { id: "mkProfileView", hidden: "hidden" });
    const profileTop = make("div", { class: "mk-profile-top" });
    const avatar = make("img", { id: "mkProfileAvatar", alt: "Profile photo", loading: "lazy", hidden: "hidden" });
    const initials = make("div", { id: "mkProfileInitials", class: "mk-profile-initials", "aria-hidden": "true" }, "M");
    const identity = make("div", { class: "mk-profile-who" });
    identity.append(make("h3", { id: "mkProfileName" }, "My Khata user"), make("p", { id: "mkProfileEmail" }, ""));
    profileTop.append(avatar, initials, identity);

    const profileForm = make("form", { id: "mkProfileForm" });
    const displayName = field("Display name", "mkProfileNameInput", "text", "Your full name", "name", true);
    const photoWrap = make("label", { class: "mk-auth-field", for: "mkProfilePhoto" });
    photoWrap.append(make("span", {}, "Profile photo (JPG, PNG or WEBP · maximum 3 MB)"));
    const photo = make("input", { id: "mkProfilePhoto", name: "avatar", type: "file", accept: "image/jpeg,image/png,image/webp" });
    photoWrap.append(photo);
    const saveProfile = make("button", { type: "submit", class: "primary-btn full-btn" }, "Save profile");
    profileForm.append(displayName.wrap, photoWrap, saveProfile);

    const passwordForm = make("form", { id: "mkPasswordForm", class: "mk-password-form" });
    passwordForm.append(make("h3", {}, "Change password"));
    const newPassword = field("New password", "mkNewPassword", "password", "At least 10 characters", "new-password", true);
    const confirmPassword = field("Confirm new password", "mkConfirmPassword", "password", "Re-enter new password", "new-password", true);
    const savePassword = make("button", { type: "submit", class: "secondary-btn full-btn" }, "Update password");
    passwordForm.append(newPassword.wrap, confirmPassword.wrap, savePassword);

    const localNote = make("p", { class: "mk-auth-note" }, "Your financial records stay on this device. Signing in links this account to your existing local finance profile; it does not upload or share financial records. Cloud sync and member invitations are not enabled yet.");
    const signOut = make("button", { type: "button", class: "secondary-btn full-btn", id: "mkAuthSignOut" }, "Sign out");
    profileView.append(profileTop, profileForm, passwordForm, signOut, localNote);
    panel.append(header, status, authView, profileView);
    overlay.append(panel);
    document.body.append(overlay);

    let mode = "signin";
    let currentUser = null;
    let recoveryMode = false;
    let previousFocus = null;
    let busy = false;

    function setMessage(text, isError) {
      status.textContent = text || "";
      status.classList.toggle("is-error", !!isError);
      status.classList.toggle("is-success", !!text && !isError);
    }
    function setBusy(value, message) {
      busy = value;
      [submit, saveProfile, savePassword, signOut, modeButton, forgotButton].forEach(button => { button.disabled = value; });
      if (message) setMessage(message, false);
    }
    function setMode(next) {
      mode = next;
      const signup = mode === "signup";
      const reset = mode === "reset";
      nameField.wrap.hidden = !signup;
      passField.wrap.hidden = reset;
      passField.input.required = !reset;
      passField.input.minLength = signup ? 10 : 1;
      passField.input.autocomplete = signup ? "new-password" : "current-password";
      $("mkAuthTitle").textContent = signup ? "Create your account" : reset ? "Reset password" : "Welcome back";
      $("mkAuthSubtitle").textContent = signup ? "One email address creates one account." : reset ? "We will send a secure password reset link." : "Sign in with your email and password.";
      submit.textContent = signup ? "Create account" : reset ? "Send reset link" : "Sign in";
      modeButton.textContent = signup ? "Already registered? Sign in" : "Create an account";
      modeButton.hidden = reset;
      forgotButton.hidden = signup || reset;
      setMessage("");
    }
    function showAuth() {
      currentUser = null;
      recoveryMode = false;
      profileTop.hidden = false;
      profileForm.hidden = false;
      signOut.hidden = false;
      localNote.hidden = false;
      authView.hidden = false;
      profileView.hidden = true;
      setMode("signin");
      accountButton.textContent = "👤 Sign in";
    }
    async function showProfile(user) {
      if (!user) return showAuth();
      currentUser = user;
      authView.hidden = true;
      profileView.hidden = false;
      $("mkAuthTitle").textContent = "Account & Profile";
      $("mkAuthSubtitle").textContent = "Manage your My Khata identity.";
      passwordForm.querySelector("h3").textContent = "Change password";
      savePassword.textContent = "Update password";
      setMessage("Loading profile…");
      try {
        const profile = await window.AppAuthProvider.getProfile(user);
        if (currentUser !== user) return;
        const fullName = profile.full_name || user.user_metadata?.full_name || "My Khata user";
        displayName.input.value = fullName;
        $("mkProfileName").textContent = fullName;
        $("mkProfileEmail").textContent = profile.email || user.email || "";
        const photoUrl = profile.avatar_url || user.user_metadata?.avatar_url || "";
        avatar.onerror = () => { avatar.hidden = true; initials.hidden = false; };
        avatar.hidden = !photoUrl;
        initials.hidden = !!photoUrl;
        if (photoUrl) avatar.src = photoUrl;
        initials.textContent = fullName.trim().charAt(0).toUpperCase() || "M";
        accountButton.textContent = "👤 Account";
        setMessage("");
      } catch (error) {
        setMessage((error && error.message) || "Could not load profile. Check the Phase 3B database setup.", true);
      }
    }
    async function openDialog() {
      previousFocus = document.activeElement;
      overlay.hidden = false;
      setMessage("");
      try {
        const session = await window.AppAuthProvider.getSession();
        if (session && session.user) await showProfile(session.user);
        else showAuth();
      } catch (error) {
        showAuth();
        setMessage(error.message || "Could not check your account session.", true);
      }
      closeButton.focus();
    }
    function closeDialog() {
      if (busy) return;
      overlay.hidden = true;
      setMessage("");
      if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
    }

    closeButton.addEventListener("click", closeDialog);
    accountButton.addEventListener("click", openDialog);
    overlay.addEventListener("click", event => { if (event.target === overlay) closeDialog(); });
    document.addEventListener("keydown", event => {
      if (overlay.hidden) return;
      if (event.key === "Escape") { event.preventDefault(); closeDialog(); }
      if (event.key === "Tab") {
        const focusable = Array.from(panel.querySelectorAll("button:not([disabled]):not([hidden]),input:not([disabled]):not([hidden])")).filter(el => el.offsetParent !== null);
        if (!focusable.length) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });
    modeButton.addEventListener("click", () => setMode(mode === "signup" ? "signin" : "signup"));
    forgotButton.addEventListener("click", () => setMode("reset"));

    authForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (busy) return;
      if (!authForm.reportValidity()) return;
      setBusy(true, "Please wait…");
      try {
        if (mode === "signup") {
          const result = await window.AppAuth.signUp({ name: nameField.input.value, email: emailField.input.value, password: passField.input.value });
          if (result.needsEmailConfirmation) {
            authForm.reset();
            setMode("signin");
            emailField.input.value = result.user?.email || emailField.input.value;
            setMessage("Account created. Confirm your email using the link we sent, then sign in.");
          } else if (result.user) { await window.AppAuth.activateAccount(result.user); await showProfile(result.user); }
        } else if (mode === "reset") {
          await window.AppAuthProvider.resetPassword(emailField.input.value);
          setMessage("If this email belongs to an account, a password reset link has been sent.");
        } else {
          const result = await window.AppAuth.signIn(emailField.input.value, passField.input.value);
          await window.AppAuth.activateAccount(result.user);
          await showProfile(result.user);
          passField.input.value = "";
        }
      } catch (error) { setMessage(error.message || "Authentication failed. Please try again.", true); }
      finally { setBusy(false); }
    });

    profileForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (busy || !currentUser || !profileForm.reportValidity()) return;
      setBusy(true, "Saving profile…");
      try {
        const selected = photo.files && photo.files[0];
        let photoUrl = avatar.hidden ? null : avatar.src;
        if (selected) photoUrl = await window.AppAuthProvider.uploadAvatar(currentUser, selected);
        const profile = await window.AppAuthProvider.updateProfile(currentUser, { full_name: displayName.input.value, avatar_url: photoUrl });
        window.AppAuth.syncLocalProfile(currentUser, profile);
        $("mkProfileName").textContent = profile.full_name;
        initials.textContent = profile.full_name.trim().charAt(0).toUpperCase() || "M";
        avatar.hidden = !profile.avatar_url;
        initials.hidden = !!profile.avatar_url;
        if (profile.avatar_url) avatar.src = profile.avatar_url;
        photo.value = "";
        setMessage("Profile updated successfully.");
      } catch (error) { setMessage(error.message || "Could not save your profile.", true); }
      finally { setBusy(false); }
    });

    passwordForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (busy || !passwordForm.reportValidity()) return;
      if (newPassword.input.value !== confirmPassword.input.value) { setMessage("The new passwords do not match.", true); confirmPassword.input.focus(); return; }
      setBusy(true, "Updating password…");
      try {
        await window.AppAuthProvider.updatePassword(newPassword.input.value);
        passwordForm.reset();
        if (recoveryMode) {
          recoveryMode = false;
          profileTop.hidden = false;
          profileForm.hidden = false;
          signOut.hidden = false;
          localNote.hidden = false;
          await showProfile(currentUser);
          setMessage("Your password has been reset successfully.");
        } else {
          setMessage("Password updated successfully.");
        }
      } catch (error) { setMessage(error.message || "Could not update password.", true); }
      finally { setBusy(false); }
    });

    signOut.addEventListener("click", async () => {
      if (busy) return;
      const approved = window.MyKhataConfirm ? await window.MyKhataConfirm.ask("Sign out of your My Khata account? Your financial records will remain on this device.", "Sign out?") : false;
      if (!approved) return;
      setBusy(true, "Signing out…");
      try { await window.AppAuth.signOut(); showAuth(); setMessage("You are signed out. Your local financial records have not been deleted."); }
      catch (error) { setMessage(error.message || "Could not sign out.", true); }
      finally { setBusy(false); }
    });

    window.AppAuthProvider.getSession().then(session => {
      if (session && session.user) accountButton.textContent = "👤 Account";
    }).catch(error => console.warn("Account session check failed:", error.message));
    window.AppAuthProvider.onAuthStateChange((event, session) => {
      accountButton.textContent = session && session.user ? "👤 Account" : "👤 Sign in";
      if (event === "SIGNED_OUT" && !overlay.hidden) showAuth();
      if (event === "PASSWORD_RECOVERY" && session && session.user) {
        recoveryMode = true;
        currentUser = session.user;
        overlay.hidden = false;
        authView.hidden = true;
        profileView.hidden = false;
        profileTop.hidden = true;
        profileForm.hidden = true;
        signOut.hidden = true;
        localNote.hidden = true;
        passwordForm.querySelector("h3").textContent = "Set a new password";
        savePassword.textContent = "Save new password";
        $("mkAuthTitle").textContent = "Reset your password";
        $("mkAuthSubtitle").textContent = "Choose a new password for your account.";
        passwordForm.reset();
        setMessage("Enter and confirm your new password.");
        newPassword.input.focus();
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
