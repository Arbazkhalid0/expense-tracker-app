/* Supabase Auth adapter for My Khata. Cloud data sync is a separate next step. */
(function () {
  "use strict";
  function client() {
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      throw new Error("Supabase library did not load. Check your internet connection and refresh.");
    }
    if (!window.MyKhataSupabaseConfig) throw new Error("Supabase configuration is missing.");
    if (!window.__myKhataSupabaseClient) {
      window.__myKhataSupabaseClient = window.supabase.createClient(
        window.MyKhataSupabaseConfig.url,
        window.MyKhataSupabaseConfig.publishableKey,
        { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
      );
    }
    return window.__myKhataSupabaseClient;
  }
  window.AppAuthProvider = Object.freeze({
    signUp: async function (details) {
      const result = await client().auth.signUp({
        email: details.email,
        password: details.password,
        options: {
          data: { full_name: details.name },
          emailRedirectTo: "https://arbazkhalid0.github.io/expense-tracker-app/"
        }
      });
      if (result.error) throw result.error;
      return { user: result.data.user, session: result.data.session, needsEmailConfirmation: !result.data.session };
    },
    signIn: async function (details) {
      const result = await client().auth.signInWithPassword({ email: details.email, password: details.password });
      if (result.error) throw result.error;
      return { user: result.data.user, session: result.data.session };
    },
    signOut: async function () {
      const result = await client().auth.signOut();
      if (result.error) throw result.error;
      return true;
    },
    resetPassword: async function (email) {
      const result = await client().auth.resetPasswordForEmail(email, {
        redirectTo: "https://arbazkhalid0.github.io/expense-tracker-app/"
      });
      if (result.error) throw result.error;
      return true;
    },
    getSession: async function () {
      const result = await client().auth.getSession();
      if (result.error) throw result.error;
      return result.data.session;
    },
    onAuthStateChange: function (callback) {
      return client().auth.onAuthStateChange(callback);
    }
  });
})();
