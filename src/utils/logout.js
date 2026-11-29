// src/utils/logout.js
export const performLogout = async (navigate, redirectPath = "/login") => {
  try {
    // Check for both token types (Suppliers use supplierToken, others use token)
    const token = localStorage.getItem("token") || localStorage.getItem("supplierToken");
    
    if (token) {
      // Tell the backend to revoke the session
      await fetch("http://localhost:5000/api/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` }
      });
    }
  } catch (err) {
    console.error("Logout API failed, but clearing local state anyway.", err);
  } finally {
    // 1. Clear EVERYTHING so the next user starts fresh
    localStorage.clear();
    sessionStorage.clear();
    
    // 2. Redirect to the correct login page
    if (navigate) {
      navigate(redirectPath, { replace: true });
    } else {
      window.location.href = redirectPath;
    }
  }
};