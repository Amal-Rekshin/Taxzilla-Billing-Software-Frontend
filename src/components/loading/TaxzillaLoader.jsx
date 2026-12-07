
import brandLogo from "../../assets/login_brand_logo.png";
import "./TaxzillaLoader.css";

export default function TaxzillaLoader({
  message = "Preparing your workspace...",
  fullScreen = false,
  className = "",
}) {
  return (
    <div
      className={`taxzilla-loader ${
        fullScreen ? "taxzilla-loader-fullscreen" : "taxzilla-loader-inline"
      } ${className}`}
    >
      <div className="taxzilla-loader-content">
        <div className="taxzilla-logo-wrapper">
          <img
            src={brandLogo}
            alt="Taxzilla Accounts Solutions"
            className="taxzilla-logo"
          />
        </div>

        <div className="taxzilla-loading-dots">
          <span />
          <span />
          <span />
        </div>

        <p className="taxzilla-loading-message">{message}</p>

        <div className="taxzilla-progress-track">
          <div className="taxzilla-progress-bar" />
        </div>

        <span className="taxzilla-loading-caption">
          ACCOUNTS MADE SIMPLE
        </span>
      </div>
    </div>
  );
}

export const TaxzillaLoading = TaxzillaLoader;
