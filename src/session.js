import { useEffect } from "react";
import { db } from "./api.js";

// Supabase remembers the login, so skip the form if an admin is still signed in
export function useStayLoggedIn(setOk, tab) {
  useEffect(() => {
    db.auth.getSession().then(async ({ data }) => {
      if (data.session && (await db.rpc("is_admin")).data) setOk(true);
    });
  }, []);
  useEffect(() => sessionStorage.setItem("tab", tab), [tab]);
}

export async function logOut() {
  await db.auth.signOut();
  sessionStorage.removeItem("tab");
  window.location.reload();
}
