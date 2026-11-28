/**
 * MASTHISHQ — NAVIGATION & LAYOUT CONTROLLER
 */

document.addEventListener("DOMContentLoaded", () => {
  // Mobile Sidebar Toggle for App Pages
  const sidebar = document.querySelector(".app-sidebar");
  const sidebarToggle = document.getElementById("sidebarToggle");
  let backdrop = document.querySelector(".mobile-nav-backdrop");

  if (!backdrop) {
    backdrop = document.createElement("div");
    backdrop.className = "mobile-nav-backdrop";
    document.body.appendChild(backdrop);
  }

  if (sidebarToggle && sidebar) {
    sidebarToggle.addEventListener("click", () => {
      sidebar.classList.toggle("open");
      backdrop.classList.toggle("active");
    });
  }

  backdrop.addEventListener("click", () => {
    if (sidebar) sidebar.classList.remove("open");
    const publicDrawer = document.getElementById("publicMobileDrawer");
    if (publicDrawer) publicDrawer.classList.remove("open");
    backdrop.classList.remove("active");
  });

  // Public Landing / Legal Mobile Navigation
  const publicMenuBtn = document.getElementById("publicMenuBtn");
  const publicDrawer = document.getElementById("publicMobileDrawer");
  if (publicMenuBtn && publicDrawer) {
    publicMenuBtn.addEventListener("click", () => {
      publicDrawer.classList.toggle("open");
      backdrop.classList.toggle("active");
    });
  }

  // Profile Dropdown Toggle
  const profileToggle = document.getElementById("profileDropdownToggle");
  const profileDropdown = document.getElementById("profileDropdown");
  if (profileToggle && profileDropdown) {
    profileToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      profileDropdown.classList.toggle("open");
    });

    document.addEventListener("click", (e) => {
      if (!profileDropdown.contains(e.target)) {
        profileDropdown.classList.remove("open");
      }
    });
  }

  // Highlight Active Link based on pathname
  const currentPath = window.location.pathname.split("/").pop() || "index.html";
  
  // App sidebar links
  document.querySelectorAll(".sidebar-link").forEach(link => {
    const href = link.getAttribute("href");
    if (href && (href === currentPath || (currentPath === "" && href === "dashboard.html"))) {
      link.classList.add("active");
    }
  });

  // Public nav links
  document.querySelectorAll(".public-header .nav-link, .public-mobile-drawer .nav-link").forEach(link => {
    const href = link.getAttribute("href");
    if (href && href === currentPath) {
      link.classList.add("active");
    }
  });
});

// Logout helper
function handleLogout() {
  confirmAction({
    title: "Sign Out",
    message: "Are you sure you want to exit Masthishq? Your session token will be cleared.",
    confirmText: "Sign Out",
    onConfirm: () => {
      if (window.Api) {
        Api.setToken(null);
        Api.setUser(null);
      }
      showToast("Signed out successfully", "info");
      setTimeout(() => {
        window.location.href = "login.html";
      }, 400);
    }
  });
}
