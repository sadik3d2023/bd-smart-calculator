#!/usr/bin/env bash
# One-time setup, run in Google Cloud Shell: lets GitHub Actions (this repository only)
# deploy to Firebase Hosting with Workload Identity Federation, so no key or secret is stored anywhere.
set -euo pipefail
P=hisab-one
REPO=sadik3d2023/bd-smart-calculator
SA=hosting-deploy@$P.iam.gserviceaccount.com
N=$(gcloud projects describe $P --format='value(projectNumber)')
echo "Project number: $N"
gcloud services enable iamcredentials.googleapis.com sts.googleapis.com firebasehosting.googleapis.com --project $P
gcloud iam service-accounts describe $SA --project $P >/dev/null 2>&1 || \
  gcloud iam service-accounts create hosting-deploy --display-name="GitHub deploy to Firebase Hosting" --project $P
for R in roles/firebasehosting.admin roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding $P --member="serviceAccount:$SA" --role=$R --condition=None -q >/dev/null
  echo "Granted $R"
done
gcloud iam workload-identity-pools describe github --location=global --project $P >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools create github --location=global --display-name="GitHub Actions" --project $P
gcloud iam workload-identity-pools providers describe github --workload-identity-pool=github --location=global --project $P >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools providers create-oidc github --workload-identity-pool=github --location=global --project $P \
    --display-name="GitHub" --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
    --attribute-condition="assertion.repository=='$REPO'"
gcloud iam service-accounts add-iam-policy-binding $SA --project $P --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$N/locations/global/workloadIdentityPools/github/attribute.repository/$REPO" >/dev/null
echo "DONE provider=projects/$N/locations/global/workloadIdentityPools/github/providers/github"
