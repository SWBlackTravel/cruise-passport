/* Cruise Passport settings. Fill these in once, from your Supabase and HubSpot accounts.
   The Supabase publishable key below is designed to be public. Never put a secret or "service_role" key here. */
window.CRUISE_PASSPORT_CONFIG = {
  supabaseUrl: "https://jzslpwwylbdbblvnwdiw.supabase.co",
  supabaseAnonKey: "sb_publishable_dtRSYfrqfsi5UG1Prr7vRA_nKjFwNtu",
  privacyUrl: "",
  /* The public address of the app, printed on share cards. For example "passport.swblack.com.au". */
  shareUrl: "",
  hubspot: {
    portalId: "",
    formId: "",
    enquiryFormId: "",
    /* HubSpot contact property names for the sign-up answers. Leave a name blank to skip that answer. */
    fields: { favouriteLine: "", cruiseStyle: "", travelParty: "", nextDestinations: "", cruiseFrequency: "",
              enquiryShip: "", enquiryMessage: "" }
  }
};
