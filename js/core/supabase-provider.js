/* My Khata — Supabase authentication and profile adapter.
 * Browser-safe: uses only the Supabase publishable key. Never put service_role here.
 */
(function () {
  "use strict";

  const PROFILE_FIELDS = "id,email,full_name,avatar_url,created_at,updated_at";
  const REDIRECT_URL = "https://arbazkhalid0.github.io/expense-tracker-app/";
  const AVATAR_BUCKET = "profile-avatars";
  const MAX_AVATAR_BYTES = 3 * 1024 * 1024;

  function client() {
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      throw new Error("Supabase library did not load. Check your internet connection and refresh.");
    }
    const config = window.MyKhataSupabaseConfig;
    if (!config || !config.url || !config.publishableKey) {
      throw new Error("Supabase configuration is missing.");
    }
    if (!window.__myKhataSupabaseClient) {
      window.__myKhataSupabaseClient = window.supabase.createClient(
        config.url,
        config.publishableKey,
        { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
      );
    }
    return window.__myKhataSupabaseClient;
  }

  function normalizedEmail(user) {
    return String(user && user.email || "").trim().toLowerCase();
  }

  async function ensureProfile(user, preferredName) {
    if (!user || !user.id) throw new Error("A valid signed-in user is required.");
    const db = client();
    const found = await db.from("profiles").select(PROFILE_FIELDS).eq("id", user.id).maybeSingle();
    if (found.error) throw found.error;
    if (found.data) return found.data;

    const row = {
      id: user.id,
      email: normalizedEmail(user),
      full_name: String(preferredName || user.user_metadata?.full_name || "").trim(),
      avatar_url: user.user_metadata?.avatar_url || null
    };
    const inserted = await db.from("profiles").insert(row).select(PROFILE_FIELDS).single();
    if (!inserted.error) return inserted.data;

    // Auth trigger and first client sign-in can race. Re-read on unique conflict.
    if (inserted.error.code === "23505") {
      const retry = await db.from("profiles").select(PROFILE_FIELDS).eq("id", user.id).single();
      if (!retry.error) return retry.data;
    }
    throw inserted.error;
  }

  async function getSession() {
    const result = await client().auth.getSession();
    if (result.error) throw result.error;
    return result.data.session;
  }

  async function signUp(details) {
    const result = await client().auth.signUp({
      email: String(details.email || "").trim().toLowerCase(),
      password: details.password,
      options: { data: { full_name: String(details.name || "").trim() }, emailRedirectTo: REDIRECT_URL }
    });
    if (result.error) throw result.error;
    if (result.data.session && result.data.user) {
      await ensureProfile(result.data.user, details.name);
    }
    return { user: result.data.user, session: result.data.session, needsEmailConfirmation: !result.data.session };
  }

  async function signIn(details) {
    const result = await client().auth.signInWithPassword({
      email: String(details.email || "").trim().toLowerCase(),
      password: details.password
    });
    if (result.error) throw result.error;
    if (result.data.user) await ensureProfile(result.data.user);
    return { user: result.data.user, session: result.data.session };
  }

  async function getProfile(user) {
    if (!user) return null;
    return ensureProfile(user);
  }

  async function updateProfile(user, values) {
    if (!user || !user.id) throw new Error("Please sign in again before updating your profile.");
    const fullName = String(values.full_name || "").trim();
    if (fullName.length < 2 || fullName.length > 80) throw new Error("Name must be between 2 and 80 characters.");
    const result = await client().from("profiles").update({ full_name: fullName, avatar_url: values.avatar_url || null, updated_at: new Date().toISOString() })
      .eq("id", user.id).select(PROFILE_FIELDS).single();
    if (result.error) throw result.error;
    // Metadata is a convenience cache; the profiles table remains the source of truth.
    const metadata = await client().auth.updateUser({ data: { full_name: fullName, avatar_url: values.avatar_url || null } });
    if (metadata.error) console.warn("Profile saved; auth metadata cache could not be refreshed:", metadata.error.message);
    return result.data;
  }

  async function uploadAvatar(user, file) {
    if (!user || !user.id || !file) throw new Error("Choose a profile photo first.");
    const allowed = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
    if (!allowed[file.type]) throw new Error("Use a JPG, PNG or WEBP image.");
    if (file.size <= 0 || file.size > MAX_AVATAR_BYTES) throw new Error("Photo must be smaller than 3 MB.");
    const db = client();
    const folder = user.id;
    const filePath = folder + "/avatar." + allowed[file.type];
    const upload = await db.storage.from(AVATAR_BUCKET).upload(filePath, file, {
      upsert: true, cacheControl: "3600", contentType: file.type
    });
    if (upload.error) throw upload.error;
    const publicResult = db.storage.from(AVATAR_BUCKET).getPublicUrl(filePath);
    if (!publicResult.data || !publicResult.data.publicUrl) throw new Error("Photo uploaded but its URL could not be created.");
    // Remove older extensions only after the replacement is safely uploaded.
    const listing = await db.storage.from(AVATAR_BUCKET).list(folder);
    if (!listing.error) {
      const obsolete = (listing.data || []).map(item => folder + "/" + item.name).filter(path => path !== filePath && /^avatar\.(jpg|png|webp)$/.test(path.slice(folder.length + 1)));
      if (obsolete.length) {
        const removal = await db.storage.from(AVATAR_BUCKET).remove(obsolete);
        if (removal.error) console.warn("Old avatar cleanup failed:", removal.error.message);
      }
    }
    return publicResult.data.publicUrl + "?v=" + Date.now();
  }

  async function resetPassword(email) {
    const result = await client().auth.resetPasswordForEmail(String(email || "").trim().toLowerCase(), { redirectTo: REDIRECT_URL });
    if (result.error) throw result.error;
    return true;
  }

  async function updatePassword(password) {
    if (typeof password !== "string" || password.length < 10) throw new Error("Password must contain at least 10 characters.");
    const result = await client().auth.updateUser({ password });
    if (result.error) throw result.error;
    return true;
  }

  window.AppAuthProvider = Object.freeze({
    signUp,
    signIn,
    signOut: async () => { const result = await client().auth.signOut(); if (result.error) throw result.error; return true; },
    resetPassword,
    updatePassword,
    getSession,
    getProfile,
    updateProfile,
    uploadAvatar,
    onAuthStateChange: callback => client().auth.onAuthStateChange(callback)
  });
})();
