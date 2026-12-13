/* My Khata — Supabase identity to local finance-session bridge.
 * This links the signed-in identity to the existing local user record without
 * changing Khata IDs or moving/deleting financial records. It is NOT cloud sync.
 */
(function () {
  "use strict";

  const LEGACY_EMAIL = "local@mykhata.app";
  let transition = Promise.resolve();
  let activation = Promise.resolve();
  let activeAuthId = null;

  function emailOf(user) {
    return String(user && user.email || "").trim().toLowerCase();
  }

  function localUserFor(authUser, profile) {
    const email = emailOf(authUser);
    if (!authUser || !authUser.id || !email) throw new Error("Supabase returned an incomplete account identity.");

    const allUsers = AppRepositories.users.findAll();
    let local = allUsers.find(item => item.supabaseAuthId === authUser.id) || null;
    if (!local) {
      local = allUsers.find(item => String(item.email || "").trim().toLowerCase() === email) || null;
    }
    if (!local) {
      const legacy = allUsers.find(item => String(item.email || "").trim().toLowerCase() === LEGACY_EMAIL) || null;
      // Only the unclaimed legacy guest identity may be adopted. Never transfer
      // a local account already linked to a different Supabase identity.
      if (legacy && !legacy.supabaseAuthId) local = legacy;
    }

    const fullName = String(profile && profile.full_name || authUser.user_metadata && authUser.user_metadata.full_name || local && local.name || "My Khata User").trim();
    const changes = {
      name: fullName || "My Khata User",
      email: email,
      emailVerified: !!(authUser.email_confirmed_at || authUser.confirmed_at),
      photoURL: profile && profile.avatar_url || authUser.user_metadata && authUser.user_metadata.avatar_url || local && local.photoURL || null,
      supabaseAuthId: authUser.id,
      authProvider: "supabase",
      updatedAt: new Date().toISOString()
    };

    if (local) {
      if (local.supabaseAuthId && local.supabaseAuthId !== authUser.id) {
        throw new Error("This local finance identity is already linked to another account.");
      }
      const updated = AppRepositories.users.update(local.id, changes);
      if (!updated) throw new Error("Could not link this account to the local finance profile.");
      return updated;
    }

    const created = AppModels.createUser({ name: changes.name, email: email });
    const inserted = AppRepositories.users.insert(Object.assign({}, created, changes));
    return inserted;
  }

  function accessibleKhatas(user) {
    const owned = AppRepositories.khatas.findAll({ ownerId: user.id });
    const memberships = AppRepositories.members.findAll({ userId: user.id, status: "active" });
    const joined = memberships.map(member => AppRepositories.khatas.findById(member.khataId)).filter(Boolean);
    const unique = new Map();
    owned.concat(joined).forEach(khata => {
      if (khata.status === "active" && AppPermissions.canAccessKhata(khata, user.id)) unique.set(khata.id, khata);
    });
    return Array.from(unique.values());
  }

  async function activateNow(user) {
    if (!window.AppCoreReady || !window.AppDatabase || !window.AppRepositories) {
      throw new Error("My Khata is still starting. Please try again in a moment.");
    }
    if (!user || !user.id) throw new Error("Please sign in with a valid account.");
    if (activeAuthId === user.id && AppSession.isActive() && AppSession.getCurrentUser()?.supabaseAuthId === user.id) {
      return { linked: true, restored: true, khataCount: AppState.get().khata.availableKhatas.length };
    }

    let profile = null;
    try { profile = await window.AppAuthProvider.getProfile(user); }
    catch (error) { console.warn("Profile lookup unavailable; using verified Auth account details.", error.message); }

    const localUser = localUserFor(user, profile);
    if (AppSession.isActive()) AppSession.end();
    let khatas = accessibleKhatas(localUser);
    AppSession.start(localUser, khatas);

    if (!khatas.length) {
      AppKhataService.create({
        name: "My Khata",
        type: "personal",
        description: "Default personal khata",
        currency: (window.AppConfig && AppConfig.DEFAULT_CURRENCY) || "PKR"
      });
      khatas = accessibleKhatas(localUser);
      AppState.set("khata.availableKhatas", khatas);
    }

    const active = khatas[0];
    if (active) AppKhataContext.setActiveKhata(active.id);
    if (active && window.AppAccountService) {
      const accountRepo = AppRepositories.forKhata("accounts", active.id);
      if (accountRepo.findAll({ isActive: true }).length === 0) {
        AppAccountService.create({ name: "Cash", type: "cash", openingBalance: 0, currency: active.currency || "PKR", description: "Default cash account" });
      }
    }

    activeAuthId = user.id;
    window.dispatchEvent(new CustomEvent("mykhata:account-session-ready", { detail: { userId: user.id, khataCount: khatas.length } }));
    return { linked: true, restored: false, khataCount: khatas.length };
  }

  function activate(user) {
    activation = activation.then(() => activateNow(user), () => activateNow(user));
    return activation;
  }

  function syncProfile(user, profile) {
    if (!user || !user.id || !profile) return false;
    const local = AppRepositories.users.findAll().find(item => item.supabaseAuthId === user.id);
    if (!local) return false;
    return !!AppRepositories.users.update(local.id, {
      name: String(profile.full_name || local.name).trim(),
      email: emailOf(user),
      photoURL: profile.avatar_url || null,
      emailVerified: !!(user.email_confirmed_at || user.confirmed_at),
      updatedAt: new Date().toISOString()
    });
  }

  async function deactivate() {
    const current = AppSession && AppSession.getCurrentUser ? AppSession.getCurrentUser() : null;
    if (current && current.supabaseAuthId) {
      AppSession.end();
      activeAuthId = null;
      if (window.AppBootstrap && window.AppBootstrap.ensureLocalSessionAndKhata) {
        window.AppBootstrap.ensureLocalSessionAndKhata();
      }
      window.dispatchEvent(new CustomEvent("mykhata:account-session-ended"));
    }
    return true;
  }

  function enqueue(session) {
    transition = transition.then(async function () {
      if (session && session.user) {
        const current = AppSession.getCurrentUser();
        if (!current || current.supabaseAuthId !== session.user.id) await activate(session.user);
      } else {
        await deactivate();
      }
    }).catch(error => console.error("My Khata account session transition failed:", error));
    return transition;
  }

  let resolveInitialReady;
  window.AppAuthSessionReady = new Promise(resolve => { resolveInitialReady = resolve; });

  function init() {
    if (!window.AppAuthProvider || window.__myKhataSessionBridgeReady) {
      if (resolveInitialReady) resolveInitialReady(false);
      return;
    }
    window.__myKhataSessionBridgeReady = true;
    window.AppAuthProvider.onAuthStateChange((event, session) => {
      if (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "PASSWORD_RECOVERY" || event === "USER_UPDATED") {
        Promise.resolve().then(() => enqueue(session));
      }
    });
    window.AppAuthProvider.getSession()
      .then(session => enqueue(session))
      .catch(error => console.warn("Could not restore Supabase session:", error.message))
      .finally(() => { if (resolveInitialReady) resolveInitialReady(true); });
  }

  window.AppAuthSessionBridge = Object.freeze({ activate, deactivate, syncProfile, init });
  init();
})();
