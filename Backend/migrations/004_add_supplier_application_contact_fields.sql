ALTER TABLE supplier
  ADD COLUMN ApplicationContactPerson VARCHAR(255) NULL,
  ADD COLUMN ApplicationContactMobile VARCHAR(32) NULL,
  ADD COLUMN ApplicationContactEmail VARCHAR(255) NULL;

UPDATE supplier
SET ApplicationContactPerson = NULLIF(Name, ''),
    ApplicationContactMobile = NULLIF(MobileNumber, ''),
    ApplicationContactEmail = NULLIF(Email, '')
WHERE (RegistrationNumber IS NOT NULL AND RegistrationNumber <> '')
   OR (CategoriesJSON IS NOT NULL AND CategoriesJSON <> '[]'
       AND DeliveryAreasJSON IS NOT NULL AND DeliveryAreasJSON <> '[]');
