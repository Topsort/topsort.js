// Maestro runs this on the host. Clears the mock's recorded requests.
var response = http.get("http://127.0.0.1:4010/__topsort_e2e/received?reset=1");

if (response.status !== 200) {
  throw new Error("Could not reset recorded requests: " + response.status + " " + response.body);
}
