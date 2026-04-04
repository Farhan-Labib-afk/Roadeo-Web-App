# Deferred Image Upload Pipeline — Scope Reconciliation

## Current Decision

As of the first-pass milestone, the project will rely on **URL-based images** for listing and inventory functionality. True image-upload support is explicitly deferred.

---

## Current State

The repository already supports image handling using a URL-based approach:

### Frontend (`NewListing.tsx`)

* Requires **3 to 6 images** per listing
* Compresses selected images into **data URLs in the browser**
* Maintains an **ordered image gallery**
* Uses the **first image as the cover image**
* Stores:

  * `imageUrl` (cover image)
  * `imageUrls` (ordered gallery array)

### Frontend Service (`listingService.ts`)

* Preserves and sends `imageUrl` and `imageUrls` in API requests
* Maintains compatibility with backend expectations

### Backend Schema

* Stores:

  * `image_url` (primary image)
  * `image_urls` (JSON array of gallery images)

This architecture is sufficient for the current milestone and enables a complete listing workflow without requiring binary file uploads.

---

## Why Upload is Deferred

True image-upload support is not included in the current scope due to the following missing components:

* No multipart middleware (e.g., multer)
* No storage provider SDK (e.g., AWS S3, Cloudinary)
* No environment variables for storage credentials
* No upload endpoints or signed upload flow
* No file validation rules (MIME types, size limits)
* No asset lifecycle management (replace/delete behavior)
* No object storage service in local development (`compose.yaml`)
* No finalized upload architecture decision

Introducing these elements would significantly increase complexity and is not required for delivering the first-pass listing and inventory features.

---

## Missing Components

The current repository does **NOT** include:

* Multipart upload handling
* Storage provider integration
* Upload-related environment configuration
* Backend upload routes or signed URL endpoints
* File validation and restriction logic
* Image lifecycle management (replacement, deletion, cleanup)
* Local or containerized object storage service

---

## Future Architecture Options

If this ticket is reopened, the project must choose one of the following upload architectures before implementation:

### 1. Backend-Proxied Multipart Uploads

* Files are uploaded to the backend using multipart/form-data
* Backend processes and uploads files to storage provider

### 2. Direct-to-Cloud Signed Uploads

* Backend generates signed URLs
* Frontend uploads files directly to storage provider

### 3. Hybrid Approach

* Combines backend validation with direct uploads

Each option has trade-offs in terms of performance, complexity, and security.

---

## Constraints

Any future upload implementation must:

* Preserve the existing `imageUrl` and `imageUrls` fields
* Maintain **ordered gallery behavior**
* Ensure the **first image remains the cover image**
* Keep API contracts compatible with current frontend types
* Be additive (not breaking existing functionality)

---

## Validation and Lifecycle Considerations (Future)

Before implementation, the following must be defined:

* Allowed MIME types (e.g., JPEG, PNG, WEBP)
* Maximum file size limits
* Image count limits per listing
* Upload ownership and authorization checks
* Replace/delete behavior for images
* Cleanup strategy for unused or deleted assets

---

## Frontend Considerations (Future)

The current frontend behavior must be preserved or adapted:

* Ordered gallery display
* Cover image selection logic
* Image count validation (3–6 images)
* Handling upload progress and failure states

The system must decide whether:

* Compression remains in the frontend
* Moves to the backend
* Or is handled by the storage provider

---

## Open Questions

The following decisions must be resolved before implementing uploads:

* Which storage provider will be used?
* Will uploads be backend-proxied or direct-to-cloud?
* Where will image compression occur (frontend, backend, or both)?
* What are the allowed MIME types and size limits?
* How will image replacement and deletion be handled?
* How will stored assets be cleaned up for deleted listings?

---

## Conclusion

The current URL-based image system is sufficient for the first-pass milestone and enables full listing and inventory functionality.

True image-upload support is **explicitly deferred** and must **NOT** be implemented until this ticket is formally reopened and all architectural decisions are finalized.

Future upload functionality must be **additive**, preserving the existing schema and API contracts while extending the system to support binary file uploads.
