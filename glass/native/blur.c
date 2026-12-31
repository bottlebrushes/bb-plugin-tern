// Tern's window glass ("Clear" material): no vibrancy material, just the window
// server's background blur under a see-through window. Electron has no API for
// either half, so bb's main process loads this module (glass/assets.ts, GLASS_CJS).
//
//   makeClear(win.getNativeWindowHandle())          window stops being opaque, clear background
//   setBlur(win.getNativeWindowHandle(), radius)    -> CGError (0 on success)
//   crispCorners(win.getNativeWindowHandle(), on)   -> corner radius set (0: system default)
//
// Build: glass/native/build.sh (universal arm64 + x86_64, N-API; no Node headers at runtime).
#include <node_api.h>
#include <objc/message.h>
#include <objc/runtime.h>
#include <stdint.h>
#include <string.h>

typedef int32_t CGSConnectionID;
extern CGSConnectionID CGSMainConnectionID(void);
extern int32_t CGSSetWindowBackgroundBlurRadius(CGSConnectionID cid, int32_t wid, int32_t radius);

static id msg_id(id target, const char *sel) { return ((id (*)(id, SEL))objc_msgSend)(target, sel_registerName(sel)); }

/** The NSWindow behind the Buffer Electron's getNativeWindowHandle() returns (an NSView pointer). */
static id window_of(napi_env env, napi_value handle) {
  void *data = NULL;
  size_t length = 0;
  if (napi_get_buffer_info(env, handle, &data, &length) != napi_ok || length < sizeof(void *)) return NULL;
  id view = NULL;
  memcpy(&view, data, sizeof(view));
  return view == NULL ? NULL : msg_id(view, "window");
}

static napi_value make_clear(napi_env env, napi_callback_info info) {
  size_t argc = 1;
  napi_value args[1];
  napi_get_cb_info(env, info, &argc, args, NULL, NULL);
  id window = argc >= 1 ? window_of(env, args[0]) : NULL;
  if (window == NULL) {
    napi_throw_type_error(env, NULL, "makeClear(handle): handle must be getNativeWindowHandle()");
    return NULL;
  }
  ((void (*)(id, SEL, char))objc_msgSend)(window, sel_registerName("setOpaque:"), 0);
  ((void (*)(id, SEL, id))objc_msgSend)(window, sel_registerName("setBackgroundColor:"), msg_id((id)objc_getClass("NSColor"), "clearColor"));
  return NULL;
}

static napi_value set_blur(napi_env env, napi_callback_info info) {
  size_t argc = 2;
  napi_value args[2];
  napi_get_cb_info(env, info, &argc, args, NULL, NULL);
  id window = argc >= 2 ? window_of(env, args[0]) : NULL;
  if (window == NULL) {
    napi_throw_type_error(env, NULL, "setBlur(handle, radius): handle must be getNativeWindowHandle()");
    return NULL;
  }
  int32_t radius = 0;
  napi_get_value_int32(env, args[1], &radius);
  long number = ((long (*)(id, SEL))objc_msgSend)(window, sel_registerName("windowNumber"));
  int32_t error = CGSSetWindowBackgroundBlurRadius(CGSMainConnectionID(), (int32_t)number, radius);

  napi_value result;
  napi_create_int32(env, error, &result);
  return result;
}

static BOOL responds(id target, SEL sel) {
  return ((BOOL (*)(id, SEL, SEL))objc_msgSend)(target, sel_registerName("respondsToSelector:"), sel);
}

// On macOS 26 and later a see-through window left at the system corner radius
// gets a smaller, feathered corner that shows a soft light band around the
// curve. Setting the same radius on the window explicitly (AppKit's private
// -[NSWindow _setCornerRadius:]) clips it with the window's own crisp corner
// mask instead, the corner opaque windows and Tern's window have. Off (or a
// radius of 0) returns the window to the system default.
static napi_value crisp_corners(napi_env env, napi_callback_info info) {
  size_t argc = 2;
  napi_value args[2];
  napi_get_cb_info(env, info, &argc, args, NULL, NULL);
  id window = argc >= 2 ? window_of(env, args[0]) : NULL;
  if (window == NULL) {
    napi_throw_type_error(env, NULL, "crispCorners(handle, on): handle must be getNativeWindowHandle()");
    return NULL;
  }
  bool on = false;
  napi_get_value_bool(env, args[1], &on);
  SEL get = sel_registerName("_cornerRadius");
  SEL set = sel_registerName("_setCornerRadius:");
  double radius = 0;
  if (responds(window, get) && responds(window, set)) {
    // Clear any explicit radius first so _cornerRadius answers the system's value.
    ((void (*)(id, SEL, double))objc_msgSend)(window, set, 0);
    if (on) {
      radius = ((double (*)(id, SEL))objc_msgSend)(window, get);
      if (radius > 0) ((void (*)(id, SEL, double))objc_msgSend)(window, set, radius);
    }
  }
  napi_value result;
  napi_create_double(env, radius, &result);
  return result;
}

NAPI_MODULE_INIT() {
  napi_value fn;
  napi_create_function(env, "makeClear", NAPI_AUTO_LENGTH, make_clear, NULL, &fn);
  napi_set_named_property(env, exports, "makeClear", fn);
  napi_create_function(env, "setBlur", NAPI_AUTO_LENGTH, set_blur, NULL, &fn);
  napi_set_named_property(env, exports, "setBlur", fn);
  napi_create_function(env, "crispCorners", NAPI_AUTO_LENGTH, crisp_corners, NULL, &fn);
  napi_set_named_property(env, exports, "crispCorners", fn);
  return exports;
}
