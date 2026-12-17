# J2 server-side validation evidence

Captured by `npm run evidence:http` on 2026-12-17T23:48:46.580Z against the real server process (http://localhost:3456, pid 27652) and a freshly seeded SQLite file.

Each request below bypasses the browser entirely (sent directly to the API), proving that validation happens on the server.

### Tampered priority/status in the body are ignored (low/other/seedling => score 3)

```http
POST /api/requests
Content-Type: application/json

{"location":"Plot 99","asset_type":"other","crop":"Tomato","growth_stage":"seedling","urgency":"low","description":"Second pump in North Field D is leaking oil and losing pressure.","priority_score":9,"priority_level":"critical","status":"resolved"}
```

**Response: 201 Created**

```
content-type: application/json; charset=utf-8
location: /api/requests/14
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "id": 14,
  "location": "Plot 99",
  "asset_type": "other",
  "crop": "Tomato",
  "growth_stage": "seedling",
  "urgency": "low",
  "description": "Second pump in North Field D is leaking oil and losing pressure.",
  "priority_score": 3,
  "priority_level": "low",
  "status": "new",
  "requester_id": 5,
  "assignee_id": null,
  "resolution_note": null,
  "created_at": "2026-12-17T23:48:46.591Z",
  "updated_at": "2026-12-17T23:48:46.591Z",
  "deadline_at": "2026-12-24T23:48:46.591Z",
  "resolved_at": null,
  "requester_name": "Nour Ibrahim",
  "assignee_name": null,
  "overdue": false,
  "deadline_hours": 168
}
```

### Empty description -> 400

```http
POST /api/requests
Content-Type: application/json

{"location":"Plot 1","asset_type":"irrigation_pump","crop":"Tomato","growth_stage":"flowering","urgency":"high","description":""}
```

**Response: 400 Bad Request**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "Validation failed.",
  "details": [
    {
      "field": "description",
      "message": "Description is required."
    }
  ]
}
```

### Description shorter than 15 characters -> 400

```http
POST /api/requests
Content-Type: application/json

{"location":"Plot 1","asset_type":"irrigation_pump","crop":"Tomato","growth_stage":"flowering","urgency":"high","description":"too short"}
```

**Response: 400 Bad Request**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "Validation failed.",
  "details": [
    {
      "field": "description",
      "message": "Description must be 15-500 characters (after trimming spaces)."
    }
  ]
}
```

### Invalid urgency -> 400

```http
POST /api/requests
Content-Type: application/json

{"location":"Plot 1","asset_type":"irrigation_pump","crop":"Tomato","growth_stage":"flowering","urgency":"urgent","description":"Second pump in North Field D is leaking oil and losing pressure."}
```

**Response: 400 Bad Request**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "Validation failed.",
  "details": [
    {
      "field": "urgency",
      "message": "Urgency must be one of: low, medium, high."
    }
  ]
}
```

### Missing location -> 400

```http
POST /api/requests
Content-Type: application/json

{"asset_type":"irrigation_pump","crop":"Tomato","growth_stage":"flowering","urgency":"high","description":"Second pump in North Field D is leaking oil and losing pressure."}
```

**Response: 400 Bad Request**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "Validation failed.",
  "details": [
    {
      "field": "location",
      "message": "Field / location is required."
    }
  ]
}
```

### Unknown asset type -> 400

```http
POST /api/requests
Content-Type: application/json

{"location":"Plot 1","asset_type":"tractor-beam","crop":"Tomato","growth_stage":"flowering","urgency":"high","description":"Second pump in North Field D is leaking oil and losing pressure."}
```

**Response: 400 Bad Request**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "Validation failed.",
  "details": [
    {
      "field": "asset_type",
      "message": "Asset type must be one of: irrigation_pump, soil_sensor, weather_sensor, gateway, machinery, valve, other."
    }
  ]
}
```

### Everything missing -> 400

```http
POST /api/requests
Content-Type: application/json

{}
```

**Response: 400 Bad Request**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "Validation failed.",
  "details": [
    {
      "field": "location",
      "message": "Field / location is required."
    },
    {
      "field": "asset_type",
      "message": "Asset type is required."
    },
    {
      "field": "crop",
      "message": "Crop is required."
    },
    {
      "field": "growth_stage",
      "message": "Growth stage is required."
    },
    {
      "field": "urgency",
      "message": "Urgency is required."
    },
    {
      "field": "description",
      "message": "Description is required."
    }
  ]
}
```

### Malformed JSON -> 400

```http
POST /api/requests
Content-Type: application/json

{"location": 
```

**Response: 400 Bad Request**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "Validation failed.",
  "details": [
    {
      "field": null,
      "message": "Request body must be a JSON object."
    }
  ]
}
```

### Duplicate open request (same asset, same field, different case) -> 409

```http
POST /api/requests
Content-Type: application/json

{"location":"north field d","asset_type":"irrigation_pump","crop":"Tomato","growth_stage":"flowering","urgency":"high","description":"Second pump in North Field D is leaking oil and losing pressure."}
```

**Response: 409 Conflict**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "An open request (#13) already exists for this asset type in \"north field d\".",
  "duplicate_id": 13
}
```

### No session -> 401

```http
POST /api/requests
Content-Type: application/json

{"location":"North Field D","asset_type":"irrigation_pump","crop":"Tomato","growth_stage":"flowering","urgency":"high","description":"Second pump in North Field D is leaking oil and losing pressure."}
```

**Response: 401 Unauthorized**

```
content-type: application/json; charset=utf-8
content-security-policy: default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self'…
x-content-type-options: nosniff
x-frame-options: SAMEORIGIN

{
  "error": "You must be logged in."
}
```
