import React from "react";
import LoyaltyPointsView from "./parties/LoyaltyPointsView";
import PartyDetailsView from "./parties/PartyDetailsView";
import TaxzillaNetworkView from "./parties/TaxzillaNetworkView";
import WhatsAppConnectView from "./parties/WhatsAppConnectView";

export default function PartiesSubView({
  subRoute,
  onNavigateToImportParties,
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  onNavigateToReport,
  onNavigateToSettings,
}) {
  switch (subRoute) {
    case "parties":
    case "party-details":
      return (
        <PartyDetailsView
          onNavigateToImportParties={onNavigateToImportParties}
          onNavigateToCreateSale={onNavigateToCreateSale}
          onNavigateToCreatePurchase={onNavigateToCreatePurchase}
          onNavigateToReport={onNavigateToReport}
          onNavigateToSettings={onNavigateToSettings}
        />
      );

    case "loyalty-points":
      return (
        <LoyaltyPointsView
          onNavigateToSale={onNavigateToCreateSale}
          onNavigateToCreatePurchase={onNavigateToCreatePurchase}
        />
      );

    case "whatsapp-connect":
      return <WhatsAppConnectView />;

    case "taxzilla-network":
      return (
        <TaxzillaNetworkView
          onNavigateToSale={onNavigateToCreateSale}
          onNavigateToCreatePurchase={onNavigateToCreatePurchase}
        />
      );

    default:
      return (
        <PartyDetailsView
          onNavigateToImportParties={onNavigateToImportParties}
          onNavigateToCreateSale={onNavigateToCreateSale}
          onNavigateToCreatePurchase={onNavigateToCreatePurchase}
        />
      );
  }
}
