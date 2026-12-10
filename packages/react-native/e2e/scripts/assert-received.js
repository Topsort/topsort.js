// Maestro runs this on the host. ACCEPTED and REJECTED are env vars from the flow.
var response = http.get("http://127.0.0.1:4010/__topsort_e2e/received");

if (response.status !== 200) {
  throw new Error("Could not read recorded requests: " + response.status + " " + response.body);
}

var payload = JSON.parse(response.body);
var requests = payload.requests;
var expectedAccepted = Number(ACCEPTED);
var expectedRejected = Number(REJECTED);
var expectedUserAgent = "@topsort/react-native-sdk 0.5.0 MaestroHarness/1";

function header(headers, name) {
  var target = name.toLowerCase();
  for (var key in headers) {
    if (key.toLowerCase() === target) {
      return headers[key];
    }
  }
  return undefined;
}

var accepted = 0;
var rejected = 0;
for (var i = 0; i < requests.length; i++) {
  var item = requests[i];
  if (item.path !== "/v2/events") {
    continue;
  }
  if (header(item.headers, "authorization") !== "Bearer e2e-token") {
    throw new Error("authorization " + JSON.stringify(item.headers));
  }
  if (header(item.headers, "x-ua") !== expectedUserAgent) {
    throw new Error("x-ua " + header(item.headers, "x-ua"));
  }
  var impression = item.body && item.body.impressions && item.body.impressions[0];
  if (!impression || impression.resolvedBidId !== "bid-e2e" || impression.deviceType !== "mobile") {
    throw new Error("impression " + JSON.stringify(item.body));
  }
  if (item.status === 204) {
    accepted++;
  } else if (item.status === 503) {
    rejected++;
  } else {
    throw new Error("unexpected event status " + item.status);
  }
}

if (accepted !== expectedAccepted || rejected !== expectedRejected) {
  throw new Error(
    "counts accepted=" + accepted + " rejected=" + rejected + " body=" + response.body,
  );
}
