// Maestro runs this on the host. MODE is an env var from the flow.
var response = http.get("http://127.0.0.1:4010/__topsort_e2e/events?mode=" + MODE);

if (response.status !== 200) {
  throw new Error(
    "Could not set events mode " + MODE + ": " + response.status + " " + response.body,
  );
}
