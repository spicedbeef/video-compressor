ALTER TABLE shipsite_contact_messages ADD COLUMN path TEXT NOT NULL DEFAULT '/contact/';
ALTER TABLE shipsite_contact_messages ADD COLUMN payload TEXT NOT NULL DEFAULT '{}';
UPDATE shipsite_contact_messages SET payload=json_object('name','','email',email,'message',message);
