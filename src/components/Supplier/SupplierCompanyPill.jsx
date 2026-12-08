import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "../../Style/components/Supplier/SupplierDashboard.css";

const SupplierCompanyPill = ({
  className = "supplier-company-pill",
  initialsClassName = "supplier-company-initials",
}) => {
  const [companyName, setCompanyName] = useState(
    () => localStorage.getItem("companyName") || "Supplier"
  );
  const [logoUrl, setLogoUrl] = useState("");
  const [logoError, setLogoError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";

    const loadCompanyProfile = async () => {
      try {
        const token = localStorage.getItem("supplierToken") || localStorage.getItem("token");
        if (!token) throw new Error("Please sign in again to load your company profile.");

        const profileResponse = await fetch("http://localhost:5000/api/supplier/profile", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        });
        const profile = await profileResponse.json();
        if (!profileResponse.ok) {
          throw new Error(profile.message || "Failed to load your company profile.");
        }

        const name = String(profile.CompanyName || "").trim() || "Supplier";
        if (cancelled) return;
        setCompanyName(name);
        localStorage.setItem("companyName", name);

        if (!profile.hasLogo) return;

        const logoResponse = await fetch("http://localhost:5000/api/supplier/logo", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!logoResponse.ok) {
          const body = await logoResponse.json().catch(() => ({}));
          throw new Error(body.message || "Failed to load your company logo.");
        }

        objectUrl = URL.createObjectURL(await logoResponse.blob());
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        setLogoUrl(objectUrl);
        setLogoError("");
      } catch (error) {
        if (!cancelled) {
          setLogoError(error.message || "Failed to load your company logo.");
          console.error("Could not load supplier company profile:", error);
        }
      }
    };

    loadCompanyProfile();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, []);

  const initials = companyName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase() || "S";

  return (
    <>
      {logoError && (
        <span className="supplier-visually-hidden" role="status">
          {logoError}
        </span>
      )}
      <Link
        to="/supplier/company-profile"
        className={className}
        aria-label={`${companyName} company profile`}
      >
        {logoUrl ? (
          <img className="supplier-company-logo-small" src={logoUrl} alt="" />
        ) : (
          <span className={initialsClassName} aria-hidden="true">{initials}</span>
        )}
        <span>{companyName}</span>
      </Link>
    </>
  );
};

export default SupplierCompanyPill;
