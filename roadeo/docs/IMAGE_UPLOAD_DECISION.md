# Image Upload Decision

## Current Decision

As of the first-pass milestone, the project will rely on URL-based images for listing and inventory functionality. This decision is based on the following considerations:

1. **Existing Functionality**:
   - The frontend (`NewListing.tsx`) already supports image processing and validation using browser-generated data URLs.
   - The backend schema supports `image_url` (primary image) and `image_urls` (ordered gallery).
   - The `listingService.ts` preserves the `imageUrl` and `imageUrls` contract.

2. **Deferred Scope**:
   - True image-upload support (e.g., multipart uploads, storage SDKs) is not required for the current milestone.
   - Adding upload infrastructure would introduce unnecessary complexity at this stage.

3. **Future Considerations**:
   - If true image-upload support is required later, it will be implemented as an additive feature without breaking the existing schema or API contract.

## Future Scope (If Reopened)

If this ticket is reopened, the following decisions must be made before implementation:

1. **Upload Architecture**:
   - Backend-proxied multipart uploads.
   - Direct-to-cloud signed uploads.
   - A hybrid model.

2. **Storage Prerequisites**:
   - Provider choice (e.g., AWS S3, Cloudinary).
   - Required environment variables for credentials.
   - Local-development fallback.
   - CI/CD expectations.

3. **Validation and Lifecycle Rules**:
   - Allowed MIME types.
   - File size limits.
   - Image count limits.
   - Replace/delete behavior.
   - Ownership checks.

4. **Frontend Integration**:
   - Maintain ordered gallery behavior.
   - Preserve cover-image selection.
   - Ensure upload progress and failure states are handled gracefully.

## Conclusion

The current architecture is sufficient for the first-pass milestone. True image-upload support remains out of scope until explicitly approved and reopened.