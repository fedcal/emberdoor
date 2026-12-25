---
title: Catalogo dei connettori
description: I connettori di piattaforma che Emberdoor conosce, cosa può leggere e modificare ciascuno, cosa non è stato accertato e come funzionano i controlli senza di essi.
sidebar:
  order: 10
last_reviewed: "2026-12-25"
---

Il catalogo è un solo file di dati, `plugins/emberdoor-core/data/connectors.json`. Ogni fatto viene da una
pagina letta nella data indicata nella riga. Nessun server è stato installato, avviato o usato con un
accesso: qui nulla è una misura. Un campo che non si è potuto accertare riporta `unknown` e dice dove si è
cercato.

## Quali hai

`emberdoor doctor` stampa, per ogni voce, `configured`, `absent` o `could-not-measure`. Legge soltanto i nomi
dei server nel `.mcp.json` del progetto e nel tuo `.claude.json`: non avvia nessuno dei tuoi server, quindi
`configured` non significa che il server risponde. Un connettore aggiunto sul tuo account claude.ai o da un
plugin non viene visto. Se il tuo server ha un nome suo, dichiaralo in `.emberdoor/config.json`:

```json
{ "connectors": { "map": { "google-analytics": "my-metrics" } } }
```

## Senza un connettore

Un controllo che ne usa i dati lavora sui file del repository o su un'esportazione che dati tu
(`source`, `retrieved`, `expires`). Registra `tier: 0`. Senza nessuno dei due esce con `2`, mai con `0`.

## Credenziali

Le chiavi restano fuori dal repository. `emberdoor connectors credentials .` fallisce su ogni file `.p8` e su
ogni file JSON con un campo `private_key`.

<!-- gen:connectors:start -->

## Voci

Valori e note sono riportati dal file di dati, in inglese. Gli elenchi di strumenti possono essere parziali; ciascuno lo dice.

### Google Search Console

`google-search-console` · Google · richiesto · verificato alla fonte · usato da M25 · da rileggere entro il 2027-03-25

- **Server:** `community`: mcp-search-console (AminForou/mcp-gsc). Google documents no server for Search Console in the pages searched; its list of supported MCP servers does not name one. A search result, not a Google page, reports an unannounced Google endpoint: not recorded as official. (fonte [1](https://github.com/AminForou/mcp-gsc) [2](https://docs.cloud.google.com/mcp/supported-products), letto il 2026-12-25)
- **Accesso:** OAuth 2.0 with a desktop client secrets file, or a service-account key file (fonte [1](https://github.com/AminForou/mcp-gsc) [2](https://developers.google.com/webmaster-tools/v1/how-tos/authorizing), letto il 2026-12-25)
- **Strumenti di lettura:** `get_capabilities`, `list_properties`, `get_site_details`, `get_search_analytics`, `get_performance_overview`, `compare_search_periods`, `get_search_by_page_query`, `get_advanced_search_analytics`, `get_ai_performance`, `diagnose_traffic_drop`, `inspect_url_enhanced`, `batch_url_inspection`, `check_indexing_issues`, `get_sitemaps`, `list_sitemaps_enhanced`. Partial: the page counts more tools than its table shows. (fonte [1](https://github.com/AminForou/mcp-gsc), letto il 2026-12-25)
- **Strumenti che agiscono:** `manage_sitemaps`, `submit_sitemap`, `add_site`, `delete_site`, `delete_sitemap`, `reauthenticate`. Writes are off unless GSC_ALLOW_WRITE or GSC_ALLOW_DESTRUCTIVE is set. (fonte [1](https://github.com/AminForou/mcp-gsc), letto il 2026-12-25)
- **Senza ritorno:** `manage_sitemaps`, `submit_sitemap`, `delete_site`, `delete_sitemap` (fonte [1](https://github.com/AminForou/mcp-gsc), letto il 2026-12-25)
- **Credenziali:** `environment-or-file`, `GSC_OAUTH_CLIENT_SECRETS_FILE`, `GSC_CREDENTIALS_PATH`, OAuth client secrets JSON (field client_secret); service-account key JSON (field private_key) (fonte [1](https://github.com/AminForou/mcp-gsc), letto il 2026-12-25)
- **Dati personali:** possible. Reads return query strings and page addresses. Google omits anonymized queries to protect privacy. (fonte [1](https://developers.google.com/webmaster-tools/v1/how-tos/all-your-data) [2](https://support.google.com/webmasters/answer/17011259?hl=en), letto il 2026-12-25)
- **Condizioni:** Google APIs Terms of Service: access only by the documented means, within the limits; no scraping, database or permanent copy of returned content.. The page does not mention AI or agents. (fonte [1](https://developers.google.com/terms), letto il 2026-12-25)
- **Licenza:** MIT. Licence of the community server. (fonte [1](https://github.com/AminForou/mcp-gsc), letto il 2026-12-25)
- **Prezzo:** The Search Console API is free of charge, within quotas. (fonte [1](https://developers.google.com/webmaster-tools/pricing), letto il 2026-12-25)
- **Nota sulla privacy** (`privacy-engineer`, 2026-12-25): Reads return search queries and page URLs; either can hold personal data. Google omits rare 'anonymized queries' for user privacy, but does not say the remaining ones are free of personal data. Store counts per check and pass or fail; never query strings, or URLs with their query part. get_site_details fields are undocumented: do not store its output.

### Google Analytics (GA4)

`google-analytics` · Google · richiesto · non contato come verificato · usato da M25 · da rileggere entro il 2027-03-25

- **Server:** `official`: analytics-mcp (googleanalytics/google-analytics-mcp). Documented on developers.google.com. No maturity label is stated. (fonte [1](https://developers.google.com/analytics/devguides/MCP) [2](https://github.com/googleanalytics/google-analytics-mcp), letto il 2026-12-25)
- **Accesso:** Google Application Default Credentials locally; OAuth 2.0 for remote HTTP. Scope analytics.readonly, plus analytics.edit for the write tools (fonte [1](https://developers.google.com/analytics/devguides/MCP) [2](https://github.com/googleanalytics/google-analytics-mcp), letto il 2026-12-25)
- **Strumenti di lettura:** `get_account_summaries`, `get_property_details`, `list_google_ads_links`, `list_property_annotations`, `list_key_events`, `get_custom_dimensions_and_metrics`, `run_report`, `run_realtime_report`, `run_funnel_report`, `run_conversions_report` (fonte [1](https://developers.google.com/analytics/devguides/MCP) [2](https://github.com/googleanalytics/google-analytics-mcp), letto il 2026-12-25)
- **Strumenti che agiscono:** `create_property_annotation`, `create_custom_dimension`, `create_key_event`. Off unless --allow-write or ANALYTICS_MCP_ALLOW_WRITE=true. (fonte [1](https://developers.google.com/analytics/devguides/MCP) [2](https://github.com/googleanalytics/google-analytics-mcp), letto il 2026-12-25)
- **Senza ritorno:** `unknown`. Which of the three create tools cannot be undone? (cercato in: <https://developers.google.com/analytics/devguides/MCP>, <https://github.com/googleanalytics/google-analytics-mcp>; 2026-12-25)
- **Credenziali:** `environment-or-file`, `GOOGLE_APPLICATION_CREDENTIALS`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, credentials JSON file (fonte [1](https://github.com/googleanalytics/google-analytics-mcp), letto il 2026-12-25)
- **Dati personali:** possible. Reports can be broken down by demographic and audience dimensions, which are subject to thresholding. (fonte [1](https://developers.google.com/analytics/devguides/reporting/data/v1/quotas), letto il 2026-12-25)
- **Condizioni:** Google APIs Terms of Service: access only by the documented means, within the limits; no scraping, database or permanent copy of returned content.. The Google Analytics terms of service were not read. (fonte [1](https://developers.google.com/terms), letto il 2026-12-25)
- **Licenza:** Apache-2.0 (fonte [1](https://github.com/googleanalytics/google-analytics-mcp), letto il 2026-12-25)
- **Prezzo:** `unknown`. Does use of the Admin and Data APIs cost anything? (cercato in: <https://developers.google.com/analytics/devguides/MCP>, <https://developers.google.com/analytics/devguides/reporting/data/v1/quotas>; 2026-12-25)
- **Nota sulla privacy** (`privacy-engineer`, 2026-12-25): Reports can return full page URLs with query strings, site search terms, transaction ids, city, age bracket and custom user-scoped dimensions; what these hold depends on the property. Thresholding covers only demographic and audience dimensions. For UTM checks request campaign dimensions only; store counts and outcomes, never rows or raw tag values, since a tag can carry an email address.
- **Osservazione locale, provenienza `unknown`:** An MCP server named analytics-mcp on one machine, exposing run_report, run_realtime_report and get_account_summaries. The name matches the official package; where that install came from was not established. (2026-12-25)

### Google Play Console

`google-play-console` · Google · richiesto · verificato alla fonte · usato da M51, M54 · da rileggere entro il 2027-03-25

- **Server:** `community`: play-store-mcp (lusky3/play-store-mcp). No Google server was found: the list of supported Google MCP servers does not name Google Play. Several community servers exist; this is one that was opened, not a recommendation. (fonte [1](https://github.com/lusky3/play-store-mcp) [2](https://docs.cloud.google.com/mcp/supported-products), letto il 2026-12-25)
- **Accesso:** A Google Cloud service account invited in Play Console (fonte [1](https://github.com/lusky3/play-store-mcp) [2](https://developers.google.com/android-publisher/getting_started), letto il 2026-12-25)
- **Strumenti di lettura:** `get_releases`, `list_track_releases`, `get_app_details`, `get_listing`, `list_all_listings`, `get_reviews`, `get_play_console_report`, `get_vitals_freshness`, `query_vitals_metrics`, `list_subscriptions`, `get_subscription_status`, `list_voided_purchases`, `list_in_app_products`, `get_in_app_product`, `get_testers`, `get_order`, `get_expansion_file`, `validate_package_name`, `validate_track`, `validate_listing_text`, `search`, `get_schema`. With its default code mode the server exposes search, get_schema and execute instead of the named tools. (fonte [1](https://github.com/lusky3/play-store-mcp), letto il 2026-12-25)
- **Strumenti che agiscono:** `deploy_app`, `deploy_app_multilang`, `batch_deploy`, `promote_release`, `halt_release`, `update_rollout`, `update_listing`, `reply_to_review`, `update_testers`, `execute` (fonte [1](https://github.com/lusky3/play-store-mcp), letto il 2026-12-25)
- **Senza ritorno:** `deploy_app`, `deploy_app_multilang`, `batch_deploy`, `promote_release`, `halt_release`, `update_rollout`, `update_listing`, `reply_to_review`, `execute`. Store releases, rollout changes and listing edits are irreversible by ROADMAP section 4.13. execute can run any of them. (fonte [1](https://github.com/lusky3/play-store-mcp), letto il 2026-12-25)
- **Credenziali:** `environment-or-file`, `GOOGLE_APPLICATION_CREDENTIALS`, `GOOGLE_PLAY_STORE_CREDENTIALS`, service-account key JSON (field private_key) (fonte [1](https://github.com/lusky3/play-store-mcp), letto il 2026-12-25)
- **Dati personali:** yes. User reviews, orders and voided purchases are reachable. (fonte [1](https://developers.google.com/android-publisher/terms) [2](https://github.com/lusky3/play-store-mcp), letto il 2026-12-25)
- **Condizioni:** Google Play Developer API terms: the Publishing API only for your own distribution, the Reporting API only for your own products, no access for third parties through your account. (fonte [1](https://developers.google.com/android-publisher/terms) [2](https://developers.google.com/terms), letto il 2026-12-25)
- **Licenza:** MIT. Licence of the community server. (fonte [1](https://github.com/lusky3/play-store-mcp), letto il 2026-12-25)
- **Prezzo:** `unknown`. Does the Google Play Developer API cost anything? (cercato in: <https://developers.google.com/android-publisher/quotas>, <https://developers.google.com/android-publisher/getting_started>; 2026-12-25)
- **Nota sulla privacy** (`privacy-engineer`, 2026-12-25): get_reviews returns author name, review text and device; orders can carry buyer postcode, state and purchase token; voided purchases carry order ids and tokens. get_testers returns Google Group addresses, not individual testers. M51 and M54 need only releases, tracks and listings: do not call the others. Store version codes, rollout state and counts. Report exports return raw rows.

### App Store Connect

`app-store-connect` · Apple · richiesto · non contato come verificato · usato da M52, M54 · da rileggere entro il 2027-03-25

- **Server:** `community`: asc-mcp (zelentsov-dev/asc-mcp). States it is unofficial and not affiliated with Apple. No Apple server was found in web searches limited to that question; that is not proof there is none. (fonte [1](https://github.com/zelentsov-dev/asc-mcp), letto il 2026-12-25)
- **Accesso:** An App Store Connect API key: a private key file, a key id and an issuer id (fonte [1](https://github.com/zelentsov-dev/asc-mcp) [2](https://developer.apple.com/tutorials/data/documentation/appstoreconnectapi/creating-api-keys-for-app-store-connect-api.json), letto il 2026-12-25)
- **Strumenti di lettura:** `apps_list`, `builds_list`, `app_versions_list`, `app_versions_get`, `app_versions_get_phased_release`, `apps_list_localizations`, `reviews_list`, `beta_groups_list_testers`, `provisioning_list_devices`, `provisioning_list_certificates`, `provisioning_get_certificate`, `provisioning_list_profiles`. Partial. The verb does not lead these names, so the gate asks for them too. (fonte [1](https://github.com/zelentsov-dev/asc-mcp), letto il 2026-12-25)
- **Strumenti che agiscono:** `app_versions_submit_for_review`, `app_versions_release`, `app_versions_create_phased_release`, `app_versions_update_phased_release`, `app_versions_delete_phased_release`, `apps_update_metadata`, `apps_create_localization`, `apps_delete_localization`, `reviews_create_response`, `beta_groups_add_testers`, `provisioning_register_device`, `provisioning_update_device`, `provisioning_revoke_certificate`, `provisioning_create_profile`, `provisioning_delete_profile`. Partial: the server lists hundreds of tools. It has a --read-only mode. (fonte [1](https://github.com/zelentsov-dev/asc-mcp), letto il 2026-12-25)
- **Senza ritorno:** `app_versions_submit_for_review`, `app_versions_release`, `app_versions_create_phased_release`, `app_versions_update_phased_release`, `app_versions_delete_phased_release`, `apps_update_metadata`, `apps_create_localization`, `apps_delete_localization`, `reviews_create_response`, `provisioning_revoke_certificate`, `provisioning_create_profile`, `provisioning_delete_profile`. Submissions, releases, metadata, certificates and profiles are irreversible by ROADMAP section 4.13. (fonte [1](https://github.com/zelentsov-dev/asc-mcp), letto il 2026-12-25)
- **Credenziali:** `file-outside-repository`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_PRIVATE_KEY_PATH`, private key file. Apple says not to keep the key in a code repository; it can be downloaded once. (fonte [1](https://github.com/zelentsov-dev/asc-mcp) [2](https://developer.apple.com/tutorials/data/documentation/appstoreconnectapi/creating-api-keys-for-app-store-connect-api.json), letto il 2026-12-25)
- **Dati personali:** yes. Customer reviews and TestFlight testers are reachable. (fonte [1](https://github.com/zelentsov-dev/asc-mcp), letto il 2026-12-25)
- **Condizioni:** Apple Services only through the mechanisms Apple provides, with your own credentials, not shared with third parties except as the agreement permits.. Only the first part of the agreement, up to section 3.2, was read; no clause about agents was looked for beyond it. (fonte [1](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/), letto il 2026-12-25)
- **Licenza:** MIT. Licence of the community server. (fonte [1](https://github.com/zelentsov-dev/asc-mcp), letto il 2026-12-25)
- **Prezzo:** `unknown`. Does use of the App Store Connect API cost anything beyond the developer program? (cercato in: <https://developer.apple.com/tutorials/data/documentation/appstoreconnectapi/creating-api-keys-for-app-store-connect-api.json>, <https://developer.apple.com/support/terms/apple-developer-program-license-agreement/>; 2026-12-25)
- **Nota sulla privacy** (`privacy-engineer`, 2026-12-25): Apple documents tester first name, last name and email, and review nickname, title and body. The server also lists devices, team members, sandbox testers, crash logs and feedback screenshots; it documents no returned fields or redaction. M52 and M54 need builds, versions and metadata only: run --read-only, avoid the other reads, store states and counts.

### Google Ads

`google-ads` · Google · proposto · verificato alla fonte · usato da M25 · da rileggere entro il 2027-03-25

- **Server:** `official`: google-ads-mcp (googleads/google-ads-mcp). Documented on developers.google.com. No maturity label is stated there. (fonte [1](https://developers.google.com/google-ads/api/docs/developer-toolkit/mcp-server) [2](https://github.com/googleads/google-ads-mcp), letto il 2026-12-25)
- **Accesso:** Application Default Credentials locally, or an OAuth 2.0 web client for remote HTTP; scope adwords (fonte [1](https://developers.google.com/google-ads/api/docs/developer-toolkit/mcp-server) [2](https://github.com/googleads/google-ads-mcp), letto il 2026-12-25)
- **Strumenti di lettura:** `search_search`, `metadata_get_resource_metadata`, `customers_list_accessible_customers` (fonte [1](https://github.com/googleads/google-ads-mcp), letto il 2026-12-25)
- **Strumenti che agiscono:** `assets_create_asset`, `assets_upload_video_asset`, `labels_manage_labels`, `labels_manage_label_associations`, `criteria_manage_negative_keywords`, `criteria_manage_shared_negative_sets`. Not read-only by default; the tools can be switched off in tools_config.yaml. (fonte [1](https://github.com/googleads/google-ads-mcp) [2](https://developers.google.com/google-ads/api/docs/developer-toolkit/mcp-server), letto il 2026-12-25)
- **Senza ritorno:** `unknown`. Which of the mutate tools cannot be undone? (cercato in: <https://developers.google.com/google-ads/api/docs/developer-toolkit/mcp-server>, <https://github.com/googleads/google-ads-mcp>; 2026-12-25)
- **Credenziali:** `environment-or-file`, `GOOGLE_APPLICATION_CREDENTIALS`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_ADS_MCP_OAUTH_CLIENT_ID`, `GOOGLE_ADS_MCP_OAUTH_CLIENT_SECRET`, credentials JSON file (fonte [1](https://github.com/googleads/google-ads-mcp), letto il 2026-12-25)
- **Dati personali:** yes. Submitted lead form fields are among the queryable resources. (fonte [1](https://developers.google.com/google-ads/api/docs/api-policy/terms) [2](https://developers.google.com/google-ads/api/fields/latest/lead_form_submission_data), letto il 2026-12-25)
- **Condizioni:** Google Ads API terms: access only through the specified methods, without hiding identity; quotas; privacy duties for personal information. (fonte [1](https://developers.google.com/google-ads/api/docs/api-policy/terms), letto il 2026-12-25)
- **Licenza:** Apache-2.0 (fonte [1](https://github.com/googleads/google-ads-mcp), letto il 2026-12-25)
- **Prezzo:** `unknown`. Does use of the Google Ads API cost anything? (cercato in: <https://developers.google.com/google-ads/api/docs/developer-toolkit/mcp-server>, <https://developers.google.com/google-ads/api/docs/api-policy/terms>; 2026-12-25)
- **Nota sulla privacy** (`privacy-engineer`, 2026-12-25): search_search accepts any listed GAQL resource, including lead_form_submission_data (submitted form answers), click_view (click ids), customer_user_access (user emails) and local_services_lead_conversation. Redaction is documented for the audit log, not for results. M25 needs final URLs: query only ad and campaign URL fields; store counts and outcomes, never rows, click ids or lead data.

### Google Merchant Center

`google-merchant-center` · Google · proposto · non contato come verificato · usato da M24, M25 · da rileggere entro il 2027-03-25

- **Server:** `official`: Merchant API MCP Access Service, https://merchantapi.googleapis.com/mcp. Experimental alpha, subject to change without notice. (fonte [1](https://developers.google.com/merchant/api/guides/agentic-tools/merchant-data-mcp), letto il 2026-12-25)
- **Accesso:** OAuth 2.0 or a service account, scope https://www.googleapis.com/auth/content (fonte [1](https://developers.google.com/merchant/api/guides/agentic-tools/merchant-data-mcp), letto il 2026-12-25)
- **Strumenti di lettura:** `get_product_by_name`, `list_products`, `report_search`, `list_data_sources`, `get_data_source`, `get_file_upload`, `list_accounts`, `list_account_issues`, `list_programs`, `list_aggregate_product_statuses`, `get_automatic_improvements` (fonte [1](https://developers.google.com/merchant/api/guides/agentic-tools/merchant-data-mcp), letto il 2026-12-25)
- **Strumenti che agiscono:** `create_data_source`, `fetch_data_source`. fetch_data_source starts an import, so it is listed as outward although the provider does not label it. (fonte [1](https://developers.google.com/merchant/api/guides/agentic-tools/merchant-data-mcp) [2](https://developers.google.com/merchant/api/reference/rest/datasources_v1/accounts.dataSources/fetch), letto il 2026-12-25)
- **Senza ritorno:** `unknown`. Can an import started by fetch_data_source, or a created data source, be undone? (cercato in: <https://developers.google.com/merchant/api/guides/agentic-tools/merchant-data-mcp>, <https://developers.google.com/merchant/api/reference/rest/datasources_v1/accounts.dataSources/fetch>; 2026-12-25)
- **Credenziali:** `file-outside-repository`, service-account key JSON (field private_key) (fonte [1](https://developers.google.com/merchant/api/guides/agentic-tools/merchant-data-mcp), letto il 2026-12-25)
- **Dati personali:** `unknown`. Can any read return personal data, for example user accounts? (cercato in: <https://developers.google.com/merchant/api/guides/agentic-tools/merchant-data-mcp>; 2026-12-25)
- **Condizioni:** `unknown`. Which terms govern automated access to this service? (cercato in: <https://developers.google.com/merchant/api/guides/agentic-tools/merchant-data-mcp>, <https://developers.google.com/terms>; 2026-12-25)
- **Licenza:** `unknown`. Under what licence is the local package published? (cercato in: <https://developers.google.com/merchant/api/guides/agentic-tools/merchant-data-mcp>; 2026-12-25)
- **Prezzo:** `unknown`. Does the service cost anything? (cercato in: <https://developers.google.com/merchant/api/guides/agentic-tools/merchant-data-mcp>; 2026-12-25)
- **Nota sulla privacy** (`privacy-engineer`, 2026-12-25): The tools read described return products, data sources, upload status, account issues and programs. The Account resource lists business name and homepage, no email. The page gives no response fields, so whether another read returns personal data is not settled; a sole trader's account name may name a person. Store counts and outcomes per product check, never account rows.

### Stripe

`stripe` · Stripe · proposto · non contato come verificato · usato da M18, M27 · da rileggere entro il 2027-03-25

- **Server:** `official`: Stripe MCP, https://mcp.stripe.com. Some tools are labelled public or private preview. (fonte [1](https://docs.stripe.com/mcp), letto il 2026-12-25)
- **Accesso:** OAuth, or an agent API key as a bearer token; full-access secret keys are refused from 2027-01-11 (fonte [1](https://docs.stripe.com/mcp), letto il 2026-12-25)
- **Strumenti di lettura:** `stripe_api_search`, `stripe_api_details`, `stripe_api_read`, `get_stripe_account_info`, `stripe_analytics`, `stripe_directory_search`, `get_balance_summary`, `search_stripe_documentation`, `stripe_implementation_planner` (fonte [1](https://docs.stripe.com/mcp), letto il 2026-12-25)
- **Strumenti che agiscono:** `stripe_api_write`, `atlas_company_formation`, `convert_currency`, `send_money`, `setup_recipient`, `transfer_money`, `send_stripe_feedback`. Stripe asks for human confirmation on some actions, among them refunds and money movement. (fonte [1](https://docs.stripe.com/mcp), letto il 2026-12-25)
- **Senza ritorno:** `stripe_api_write`, `convert_currency`, `send_money`, `transfer_money`. stripe_api_write covers POST, PATCH, PUT and DELETE, refunds included. (fonte [1](https://docs.stripe.com/mcp), letto il 2026-12-25)
- **Credenziali:** `environment-or-client-store`, an API key in a configuration file (fonte [1](https://docs.stripe.com/mcp), letto il 2026-12-25)
- **Dati personali:** yes. Customer and payment records are reachable. (fonte [1](https://docs.stripe.com/mcp), letto il 2026-12-25)
- **Condizioni:** Stripe Services Agreement: the user is solely responsible for each action an AI agent initiates.. Only the first part of the page was read. (fonte [1](https://stripe.com/legal/ssa), letto il 2026-12-25)
- **Licenza:** `unknown`. Under what licence is the server offered? (cercato in: <https://docs.stripe.com/mcp>, <https://stripe.com/legal/ssa>; 2026-12-25)
- **Prezzo:** `unknown`. Does use of the server cost anything? (cercato in: <https://docs.stripe.com/mcp>; 2026-12-25)
- **Nota sulla privacy** (`privacy-engineer`, 2026-12-25): stripe_api_read reaches customers (name, email, phone, addresses, free-form metadata), charges, payment methods, disputes and cardholders; stripe_analytics runs SQL over reporting tables. Store counts, totals and outcomes; never object ids, emails, metadata or card details. Use a sandbox or an agent key limited to the needed reads. A platform key can also reach connected accounts' customers.

### Bing Webmaster Tools

`bing-webmaster-tools` · Microsoft · proposto · non contato come verificato · usato da M25 · da rileggere entro il 2027-03-25

- **Server:** `community`: mcp-server-bwt (zizzfizzix). No Microsoft server was found in one web search. (fonte [1](https://pypi.org/project/mcp-server-bwt/), letto il 2026-12-25)
- **Accesso:** A Bing Webmaster API key; Microsoft also offers OAuth 2.0 and recommends it (fonte [1](https://pypi.org/project/mcp-server-bwt/) [2](https://learn.microsoft.com/en-us/bingwebmaster/getting-access), letto il 2026-12-25)
- **Strumenti di lettura:** `get_sites`, `get_site_roles`, `get_site_moves`, `get_feeds`, `get_feed_details`, `get_url_submission_quota`, `get_content_submission_quota`, `get_fetched_urls`, `get_fetched_url_details`, `get_query_stats`, `get_query_traffic_stats`, `get_query_page_stats`, `get_query_page_detail_stats`, `get_page_stats`, `get_page_query_stats`, `get_rank_and_traffic_stats`, `get_crawl_stats`, `get_crawl_settings`, `get_crawl_issues`, `get_keyword`, `get_keyword_stats`, `get_related_keywords`, `get_link_counts`, `get_url_links`, `get_deep_link`, `get_deep_link_blocks`, `get_deep_link_algo_urls`, `get_connected_pages`, `get_url_info`, `get_url_traffic_info`, `get_children_url_info`, `get_children_url_traffic_info`, `get_blocked_urls`, `get_active_page_preview_blocks`, `get_country_region_settings`, `get_query_parameters` (fonte [1](https://pypi.org/project/mcp-server-bwt/), letto il 2026-12-25)
- **Strumenti che agiscono:** `add_site`, `verify_site`, `remove_site`, `add_site_roles`, `remove_site_role`, `submit_site_move`, `submit_url`, `submit_url_batch`, `submit_content`, `submit_feed`, `remove_feed`, `fetch_url`, `save_crawl_settings`, `add_deep_link_block`, `remove_deep_link_block`, `update_deep_link`, `add_connected_page`, `add_blocked_url`, `remove_blocked_url`, `add_page_preview_block`, `remove_page_preview_block`, `add_country_region_settings`, `remove_country_region_settings`, `add_query_parameter`, `remove_query_parameter`, `enable_disable_query_parameter`. The gate asks for fetch_url only on a server whose name holds bing, bwt or webmaster; under another name, set through connectors.map or not, it reads as a read. (fonte [1](https://pypi.org/project/mcp-server-bwt/), letto il 2026-12-25)
- **Senza ritorno:** `submit_site_move`, `submit_url`, `submit_url_batch`, `submit_content`, `submit_feed`. What was submitted to a search engine cannot be taken back. (fonte [1](https://pypi.org/project/mcp-server-bwt/), letto il 2026-12-25)
- **Credenziali:** `environment`, `BING_WEBMASTER_API_KEY` (fonte [1](https://pypi.org/project/mcp-server-bwt/) [2](https://learn.microsoft.com/en-us/bingwebmaster/getting-access), letto il 2026-12-25)
- **Dati personali:** yes. Site role reads return email addresses. Whether query statistics hold personal data is not established. (fonte [1](https://learn.microsoft.com/en-us/dotnet/api/microsoft.bing.webmaster.api.interfaces.siteroles) [2](https://pypi.org/project/mcp-server-bwt/), letto il 2026-12-25)
- **Condizioni:** `unknown`. Which terms govern automated use of the Bing Webmaster API? (cercato in: <https://learn.microsoft.com/en-us/bingwebmaster/getting-access>, <https://www.microsoft.com/en-us/servicesagreement>; 2026-12-25)
- **Licenza:** MIT. Licence of the community server. (fonte [1](https://pypi.org/project/mcp-server-bwt/), letto il 2026-12-25)
- **Prezzo:** `unknown`. Does use of the API cost anything? (cercato in: <https://learn.microsoft.com/en-us/bingwebmaster/getting-access>; 2026-12-25)
- **Nota sulla privacy** (`privacy-engineer`, 2026-12-25): get_site_roles returns email addresses of site users, including delegators. Query statistics and URL reads return search terms and page addresses; no Microsoft page read says whether rare or personal queries are removed, so treat them as possibly personal. M25 does not need get_site_roles: do not call it. Store counts and outcomes, never queries, full URLs or emails.

### HubSpot

`hubspot` · HubSpot · proposto · verificato alla fonte · usato da M24 · da rileggere entro il 2027-03-25

- **Server:** `official`: HubSpot remote MCP server, https://mcp.hubspot.com (fonte [1](https://developers.hubspot.com/ai-tools/mcp) [2](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/integrate-with-the-remote-hubspot-mcp-server), letto il 2026-12-25)
- **Accesso:** OAuth with PKCE, acting as the user who authorised it (fonte [1](https://developers.hubspot.com/ai-tools/mcp) [2](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/integrate-with-the-remote-hubspot-mcp-server), letto il 2026-12-25)
- **Strumenti di lettura:** `get_user_details`, `get_organization_details`, `discover_hubspot_schema`, `search_crm_objects`, `get_crm_objects`, `query_crm_data`, `search_owners`, `search_properties`, `get_properties`, `query_segments`, `get_campaign_attribution_reports`, `read_campaign_data`, `get_marketing_email_analytics`, `get_aeo_metrics`, `search_intent_signals`, `get_social_channels`, `read_social_posts`, `get_social_post_analytics`, `get_content_analytics_report`, `render_asset`, `search_conversations`, `get_conversation_channel_metadata`, `search_communications`, `get_sequences`, `get_sequence_enrollments`, `get_sales_templates`. Read or write is judged from each description: the page does not label them. (fonte [1](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/remote-mcp-server-tools), letto il 2026-12-25)
- **Strumenti che agiscono:** `manage_onboarding`, `manage_crm_objects`, `manage_custom_properties`, `manage_custom_pipelines`, `manage_association_labels`, `manage_custom_object_types`, `manage_object_type_renames`, `manage_object_type_activations`, `manage_segment`, `manage_campaign_objects`, `manage_marketing_email`, `manage_aeo_prompts`, `manage_aeo_recommendations`, `manage_social_posts`, `manage_landing_page`, `manage_website_page`, `manage_blog_post`, `manage_sequence_enrollments`, `manage_sequences`, `manage_sales_templates`, `manage_saved_reports`, `submit_feedback` (fonte [1](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/remote-mcp-server-tools), letto il 2026-12-25)
- **Senza ritorno:** `unknown`. Which of the manage tools cannot be undone? (cercato in: <https://developers.hubspot.com/docs/apps/developer-platform/build-apps/remote-mcp-server-tools>, <https://developers.hubspot.com/docs/apps/developer-platform/build-apps/integrate-with-the-remote-hubspot-mcp-server>; 2026-12-25)
- **Credenziali:** `client-store`, a client id and secret of an MCP connector (fonte [1](https://developers.hubspot.com/ai-tools/mcp), letto il 2026-12-25)
- **Dati personali:** yes. CRM records, activities and conversations. The provider says Sensitive Data properties are not available; a Super Admin can grant one connector read access to them. (fonte [1](https://developers.hubspot.com/ai-tools/mcp) [2](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/integrate-with-the-remote-hubspot-mcp-server), letto il 2026-12-25)
- **Condizioni:** HubSpot Developer Terms: published tools only; agents are bound by the terms; customer data may not be used to train or tune models. (fonte [1](https://legal.hubspot.com/developer-terms), letto il 2026-12-25)
- **Licenza:** `unknown`. Under what licence is the server offered? (cercato in: <https://developers.hubspot.com/ai-tools/mcp>, <https://legal.hubspot.com/developer-terms>; 2026-12-25)
- **Prezzo:** Included with every HubSpot seat for AI tools; what you build yourself counts toward the API capacity of the plan. (fonte [1](https://developers.hubspot.com/ai-tools/mcp), letto il 2026-12-25)
- **Nota sulla privacy** (`privacy-engineer`, 2026-12-25): Reads return contacts, owners' names and emails, per-contact email engagement, and the content of calls, emails, notes and inbox conversations. Vendor pages differ on Sensitive Data: 'never available', yet a Super Admin can grant Claude's connector read access. Access follows the signed-in user. Store counts and outcomes, never records, ids or message text; avoid the conversation and communication searches.

### Zendesk

`zendesk` · Zendesk · proposto · non contato come verificato · usato da M27 · da rileggere entro il 2027-03-25

- **Server:** `official`: Zendesk MCP Server. In early access by enrolment from 2026-11-10, reached through Zendesk Bridge; not generally available. The MCP client Zendesk ships is a different product. (fonte [1](https://www.zendesk.com/newsroom/articles/relate-2026/) [2](https://support.zendesk.com/hc/en-us/articles/11458059060250-Zendesk-Bridge-FAQ-EAP), letto il 2026-12-25)
- **Accesso:** OAuth 2.1, with an identity of the agent (fonte [1](https://support.zendesk.com/hc/en-us/articles/11458059060250-Zendesk-Bridge-FAQ-EAP), letto il 2026-12-25)
- **Strumenti di lettura:** `unknown`. Which tools does the server expose? The page counts more than 400 tools and names none. (cercato in: <https://support.zendesk.com/hc/en-us/articles/11458059060250-Zendesk-Bridge-FAQ-EAP>, <https://www.zendesk.com/newsroom/articles/relate-2026/>; 2026-12-25)
- **Strumenti che agiscono:** `unknown`. Which tools write? The page counts more than 400 tools and names none. (cercato in: <https://support.zendesk.com/hc/en-us/articles/11458059060250-Zendesk-Bridge-FAQ-EAP>, <https://www.zendesk.com/newsroom/articles/relate-2026/>; 2026-12-25)
- **Senza ritorno:** `unknown`. Which tools cannot be undone? (cercato in: <https://www.zendesk.com/newsroom/articles/relate-2026/>; 2026-12-25)
- **Credenziali:** `unknown`. Where does the credential live? (cercato in: <https://support.zendesk.com/hc/en-us/articles/11458059060250-Zendesk-Bridge-FAQ-EAP>, <https://www.zendesk.com/company/agreements-and-terms/application-developer-api-license-agreement/>; 2026-12-25)
- **Dati personali:** yes. Tickets and customer data, including those of end users. (fonte [1](https://www.zendesk.com/company/agreements-and-terms/application-developer-api-license-agreement/) [2](https://www.zendesk.com/newsroom/articles/relate-2026/), letto il 2026-12-25)
- **Condizioni:** Zendesk API licence: only what the customer function needs; no bulk export, background collection, persistent copies or model training. (fonte [1](https://www.zendesk.com/company/agreements-and-terms/application-developer-api-license-agreement/), letto il 2026-12-25)
- **Licenza:** `unknown`. Under what licence is the server offered? (cercato in: <https://www.zendesk.com/newsroom/articles/relate-2026/>; 2026-12-25)
- **Prezzo:** Free during the early access; pricing at general availability is not set. (fonte [1](https://support.zendesk.com/hc/en-us/articles/11458059060250-Zendesk-Bridge-FAQ-EAP), letto il 2026-12-25)
- **Nota sulla privacy** (`privacy-engineer`, 2026-12-25): The announcement says the server exposes tickets, knowledge and customer data; tools and returned fields are not published, so what a read returns is not settled. Assume ticket text, requester identity and attachments until shown otherwise. Store counts and outcomes only, never ticket text, ids or requesters. Zendesk's API licence bars persistent copies and asks prompt deletion.

### QuickBooks Online

`quickbooks` · Intuit · proposto · non contato come verificato · usato da M18 · da rileggere entro il 2027-03-25

- **Server:** `official`: intuit/quickbooks-online-mcp-server, run locally. Published under the intuit organisation on GitHub. (fonte [1](https://github.com/intuit/quickbooks-online-mcp-server), letto il 2026-12-25)
- **Accesso:** OAuth 2.0 with an app registered on the Intuit Developer Portal (fonte [1](https://github.com/intuit/quickbooks-online-mcp-server), letto il 2026-12-25)
- **Strumenti di lettura:** `get_invoice`, `search_bills`, `get_balance_sheet`, `get_profit_and_loss`, `get_cash_flow`, `get_trial_balance`, `get_general_ledger`, `get_customer_sales`, `get_aged_receivables`, `get_aged_payables`, `get_vendor_expenses`, `get_preferences`, `get_tax_code`, `search_tax_rates`, `get_tax_agency`. Partial: names follow verb_entity; get_ and search_ are reads. (fonte [1](https://github.com/intuit/quickbooks-online-mcp-server), letto il 2026-12-25)
- **Strumenti che agiscono:** `create_customer`, `send_invoice`, `update_company_info`, `delete_payment`. Partial: examples of create_, send_, update_ and delete_. Each group can be switched off. (fonte [1](https://github.com/intuit/quickbooks-online-mcp-server), letto il 2026-12-25)
- **Senza ritorno:** `send_invoice`, `delete_payment`. A sent invoice and a deleted payment; other delete_ tools are of the same kind. (fonte [1](https://github.com/intuit/quickbooks-online-mcp-server), letto il 2026-12-25)
- **Credenziali:** `environment-or-file`, `QUICKBOOKS_CLIENT_ID`, `QUICKBOOKS_CLIENT_SECRET`, `QUICKBOOKS_REFRESH_TOKEN`, `QUICKBOOKS_REALM_ID`, `QUICKBOOKS_TOKEN_STORE_PATH`, a .env file holding the refresh token. By default the server writes the token into a .env file in its own folder; set QUICKBOOKS_TOKEN_STORE_PATH to a path outside any repository. (fonte [1](https://github.com/intuit/quickbooks-online-mcp-server), letto il 2026-12-25)
- **Dati personali:** yes. Customers, employees and financial records. (fonte [1](https://github.com/intuit/quickbooks-online-mcp-server), letto il 2026-12-25)
- **Condizioni:** `unknown`. Which terms govern automated access? (cercato in: <https://developer.intuit.com/app/developer/qbo/docs/legal-agreements/intuit-terms-of-service-for-intuit-developer-services>; 2026-12-25)
- **Licenza:** `unknown`. Which licence applies? The LICENSE file is Apache-2.0 and the README says MIT. (cercato in: <https://github.com/intuit/quickbooks-online-mcp-server/blob/HEAD/LICENSE>, <https://github.com/intuit/quickbooks-online-mcp-server>; 2026-12-25)
- **Prezzo:** `unknown`. Does use of the QuickBooks API cost anything? (cercato in: <https://github.com/intuit/quickbooks-online-mcp-server>, <https://developer.intuit.com/app/developer/qbo/docs/legal-agreements/intuit-terms-of-service-for-intuit-developer-services>; 2026-12-25)
- **Nota sulla privacy** (`privacy-engineer`, 2026-12-25): The server documents reads of customers, vendors, employees, time activities, attachments, invoices and ledger reports; returned fields are not documented. Ledger and receivables reports may name people. Read tools cannot be switched off, only writes. Store counts, control totals and outcomes; never names, invoice lines, attachments or employee and time records. Do not call employee or time reads.

<!-- gen:connectors:end -->
