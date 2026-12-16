#ifndef SECUREVAULT_CORE_H
#define SECUREVAULT_CORE_H

#ifdef __cplusplus
extern "C" {
#endif

char* sv_invoke(const char* cmd, const char* args_json);
void sv_free_string(char* ptr);

#ifdef __cplusplus
}
#endif

#endif // SECUREVAULT_CORE_H
