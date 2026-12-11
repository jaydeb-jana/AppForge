# PulseFlow SaaS (EJS + Express)

A production-style, mobile-first SaaS web application built with **Express + EJS**, ready to deploy on **Render** and convert into a native Android APK using **AppForge Enterprise**.

## Features Included (Great for Native APK Testing)
- **Server-Rendered EJS Views** with responsive Mobile Bottom Tab Navigation + Desktop Sidebar
- **Authentication Flow** (`/login`, `/register`, `/logout`) with pre-filled 1-click Demo Sign-In
- **Workspace Dashboard** (`/dashboard`) with live KPIs, quick task creation, status toggling, and pull-to-refresh friendly layout
- **Projects Management** (`/projects`) with search/filter, create & delete projects
- **Revenue & Usage Analytics** (`/analytics`) with crisp SVG charts
- **Billing & Subscriptions** (`/billing`) with plan upgrades and **Invoice Download (`.txt`)** to test native Android `DownloadManager`
- **Settings & Native Bridge Lab** (`/settings`) with:
  - Avatar / File Upload (`<input type="file">`) to test Android Camera/Gallery access
  - GPS Geolocation check (`navigator.geolocation`) to test Android Location permissions
  - External links, `mailto:`, and `tel:` schemes

## Run Locally
```bash
npm install
npm start
```
Open `http://localhost:4000`

## Deploy on Render
1. Push the `pulseflow-saas` folder to a GitHub repository (or connect your repo and set **Root Directory** to `pulseflow-saas`).
2. Create a **New Web Service** on [Render](https://render.com):
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
3. Once live (e.g. `https://pulseflow-saas.onrender.com`), paste the URL into **AppForge Enterprise** (`http://localhost:3050`), click **Auto-Detect**, and build your production APK!
