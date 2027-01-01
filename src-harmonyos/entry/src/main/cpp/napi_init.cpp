#include "napi/native_api.h"
#include "securevault_core.h"
#include <string>

static std::string GetStringArg(napi_env env, napi_value val) {
  size_t len = 0;
  napi_get_value_string_utf8(env, val, nullptr, 0, &len);
  std::string out(len, '\0');
  if (len > 0) {
    napi_get_value_string_utf8(env, val, &out[0], len + 1, &len);
  }
  return out;
}

static void WipeString(std::string& s) {
  if (!s.empty()) {
    volatile char* p = &s[0];
    for (size_t i = 0; i < s.size(); ++i) {
      p[i] = 0;
    }
    s.clear();
  }
}

static napi_value SvInvoke(napi_env env, napi_callback_info info) {
  size_t argc = 2;
  napi_value args[2] = {nullptr};
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  if (argc < 2) {
    napi_value empty;
    napi_create_string_utf8(env, "{\"ok\":false,\"error\":\"ERR_ARGS\"}", NAPI_AUTO_LENGTH, &empty);
    return empty;
  }
  std::string cmd = GetStringArg(env, args[0]);
  std::string jsonArgs = GetStringArg(env, args[1]);
  char* raw = sv_invoke(cmd.c_str(), jsonArgs.c_str());
  WipeString(jsonArgs);
  napi_value result;
  napi_create_string_utf8(env, raw ? raw : "{\"ok\":false,\"error\":\"ERR_NULL\"}", NAPI_AUTO_LENGTH, &result);
  if (raw) {
    sv_free_string(raw);
  }
  return result;
}

struct AsyncInvokeContext {
  napi_async_work work = nullptr;
  napi_deferred deferred = nullptr;
  std::string cmd;
  std::string jsonArgs;
  std::string response;
};

static void AsyncExecute(napi_env /*env*/, void* data) {
  auto* ctx = static_cast<AsyncInvokeContext*>(data);
  char* raw = sv_invoke(ctx->cmd.c_str(), ctx->jsonArgs.c_str());
  if (raw) {
    ctx->response.assign(raw);
    sv_free_string(raw);
  } else {
    ctx->response = "{\"ok\":false,\"error\":\"ERR_NULL\"}";
  }
}

static void AsyncComplete(napi_env env, napi_status status, void* data) {
  auto* ctx = static_cast<AsyncInvokeContext*>(data);
  napi_value result = nullptr;
  if (status == napi_ok) {
    napi_create_string_utf8(env, ctx->response.c_str(), ctx->response.size(), &result);
    napi_resolve_deferred(env, ctx->deferred, result);
  } else {
    napi_create_string_utf8(env, "{\"ok\":false,\"error\":\"ERR_ASYNC_WORK\"}", NAPI_AUTO_LENGTH, &result);
    napi_resolve_deferred(env, ctx->deferred, result);
  }
  WipeString(ctx->jsonArgs);
  WipeString(ctx->response);
  napi_delete_async_work(env, ctx->work);
  delete ctx;
}

static napi_value SvInvokeAsync(napi_env env, napi_callback_info info) {
  size_t argc = 2;
  napi_value args[2] = {nullptr};
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);

  napi_value promise = nullptr;
  napi_deferred deferred = nullptr;
  napi_create_promise(env, &deferred, &promise);

  if (argc < 2) {
    napi_value errStr = nullptr;
    napi_create_string_utf8(env, "{\"ok\":false,\"error\":\"ERR_ARGS\"}", NAPI_AUTO_LENGTH, &errStr);
    napi_resolve_deferred(env, deferred, errStr);
    return promise;
  }

  auto* ctx = new AsyncInvokeContext();
  ctx->deferred = deferred;
  ctx->cmd = GetStringArg(env, args[0]);
  ctx->jsonArgs = GetStringArg(env, args[1]);

  napi_value workName = nullptr;
  napi_create_string_utf8(env, "SecureVaultCoreAsync", NAPI_AUTO_LENGTH, &workName);
  napi_status createStatus =
      napi_create_async_work(env, nullptr, workName, AsyncExecute, AsyncComplete, ctx, &ctx->work);
  if (createStatus != napi_ok) {
    WipeString(ctx->jsonArgs);
    delete ctx;
    napi_value errStr = nullptr;
    napi_create_string_utf8(env, "{\"ok\":false,\"error\":\"ERR_ASYNC_WORK\"}", NAPI_AUTO_LENGTH, &errStr);
    napi_resolve_deferred(env, deferred, errStr);
    return promise;
  }
  napi_status queueStatus = napi_queue_async_work(env, ctx->work);
  if (queueStatus != napi_ok) {
    napi_delete_async_work(env, ctx->work);
    WipeString(ctx->jsonArgs);
    delete ctx;
    napi_value errStr = nullptr;
    napi_create_string_utf8(env, "{\"ok\":false,\"error\":\"ERR_ASYNC_WORK\"}", NAPI_AUTO_LENGTH, &errStr);
    napi_resolve_deferred(env, deferred, errStr);
    return promise;
  }

  return promise;
}

EXTERN_C_START
static napi_value Init(napi_env env, napi_value exports) {
  napi_property_descriptor desc[] = {
      {"svInvoke", nullptr, SvInvoke, nullptr, nullptr, nullptr, napi_default, nullptr},
      {"svInvokeAsync", nullptr, SvInvokeAsync, nullptr, nullptr, nullptr, napi_default, nullptr}
  };
  napi_define_properties(env, exports, sizeof(desc) / sizeof(desc[0]), desc);
  return exports;
}
EXTERN_C_END

static napi_module securevaultModule = {
    .nm_version = 1,
    .nm_flags = 0,
    .nm_filename = nullptr,
    .nm_register_func = Init,
    .nm_modname = "securevault_napi",
    .nm_priv = nullptr,
    .reserved = {0},
};

extern "C" __attribute__((constructor)) void RegisterSecureVaultModule(void) {
  napi_module_register(&securevaultModule);
}
