package com.mobileqalab

import android.content.Context
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

class PendingAssignmentsPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
      listOf(PendingAssignmentsModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> =
      emptyList()
}

class PendingAssignmentsModule(context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context) {
  private val preferences = context.getSharedPreferences("pending_assignments", Context.MODE_PRIVATE)

  override fun getName() = "PendingAssignments"

  @ReactMethod
  fun read(runId: String, promise: Promise) {
    try {
      promise.resolve(preferences.getString(runId, null))
    } catch (error: Exception) {
      promise.reject("PENDING_READ_FAILED", error)
    }
  }

  @ReactMethod
  fun write(runId: String, snapshot: String, promise: Promise) {
    try {
      // Resolve only after the snapshot is durable across a real process stop.
      if (preferences.edit().putString(runId, snapshot).commit()) {
        promise.resolve(null)
      } else {
        promise.reject("PENDING_WRITE_FAILED", "Could not commit assignment state")
      }
    } catch (error: Exception) {
      promise.reject("PENDING_WRITE_FAILED", error)
    }
  }
}
