import { createBrowserRouter } from "react-router-dom";
import MainLayout from "./layout";
import { ForgotPassword, Login, ResetPassword, SignUp } from "../modules/auth";
import { AiInvoicePage, InvoiceDetailsPage, InvoiceListPage, RecurringInvoicesPage, PublicInvoicePage } from "../modules/billing";
import { DashboardPage } from "../modules/revenue-intelligence";
import { AutomationSettingsPage } from "../modules/revenue-automation";
import { ClientsPage, ClientRiskPage } from "../modules/clients";
import { SettingsPage } from "../modules/settings";
import HomeLandingPage from "./Home";
import ErrorPage from "./ErrorPage";
import { PrivacyPage, TermsPage } from "./LegalPages";

export const router = createBrowserRouter([
  // One parent so a crash on any page shows ErrorPage, never a blank screen.
  { errorElement: <ErrorPage />, children: [
  {
    path: "/",
    element: <HomeLandingPage />,
  },
  { path: "/privacy", element: <PrivacyPage /> },
  { path: "/terms", element: <TermsPage /> },
  
  {
    path: "/auth",
    children: [
      {
        path: "/auth/login",
        element: <Login />,
      },
      {
        path: "/auth/signup",
        element: <SignUp />,
      },
      {
        path: "/auth/forgot-password",
        element: <ForgotPassword />,
      },
      {
        path: "/auth/reset-password",
        element: <ResetPassword />,
      },
      
      
    ],
  },
  
  { path: "/invoice/:token", 
    element: <PublicInvoicePage /> 
  },

  
  {
    element: <MainLayout />,
    children: [
      {
        path: "/dashboard",
        element: <DashboardPage />,
      },
      {
        path: "/billing/invoices",
        element: <InvoiceListPage />,
      },
      {
        path: "/billing/invoices/:id",
        element: <InvoiceDetailsPage />,
      },
      {
        path: "/billing/recurring",
        element: <RecurringInvoicesPage />,
      },
      
      {
        path: "/clients",
        element: <ClientsPage />,
      },
      {
        path: "/clients/risk",
        element: <ClientRiskPage />,
      },
      {
        path: "/revenue",
        element: <AutomationSettingsPage />,
      },
      {
        path: "/billing/ai",
        element: <AiInvoicePage />,
      },
      {
        path: "/settings",
        element: <SettingsPage />,
      },
    ],
  },
  ] },
]);
