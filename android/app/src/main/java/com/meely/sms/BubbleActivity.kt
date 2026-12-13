package com.meely.sms

import android.app.Application
import android.content.Context
import com.facebook.react.PackageList
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.ReactHost
import com.facebook.react.bridge.JSBundleLoader
import com.facebook.react.common.annotations.UnstableReactNativeAPI
import com.facebook.react.defaults.DefaultComponentsRegistry
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.facebook.react.defaults.DefaultReactHostDelegate
import com.facebook.react.defaults.DefaultTurboModuleManagerDelegate
import com.facebook.react.fabric.ComponentFactory
import com.facebook.react.runtime.ReactHostImpl
import com.facebook.react.runtime.hermes.HermesInstance
import com.meely.BuildConfig

/**
 * Activité affichée dans la bulle Android : même écran React Native que
 * l'app principale, mais sur un ReactHost DÉDIÉ.
 *
 * Le host principal est partagé avec MainActivity et son état de vie est
 * global : la pause de l'une des activités gelait l'interface de l'autre
 * (freeze constaté après usage des bulles). Un host isolé par bulle
 * (construit comme l'usine interne de RN, sans son cache singleton)
 * supprime ce couplage. Le thread cible arrive en extras (`threadId`,
 * `address`), consommés côté JS par `consumeBubbleOpen`.
 */
class BubbleActivity : ReactActivity() {

  override fun getMainComponentName(): String = "meely"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
      object : DefaultReactActivityDelegate(this, mainComponentName) {
        override fun getReactHost(): ReactHost = bubbleHost(applicationContext)
      }

  companion object {
    @Volatile private var sharedHost: ReactHost? = null

    @OptIn(UnstableReactNativeAPI::class)
    fun bubbleHost(context: Context): ReactHost {
      sharedHost?.let { return it }
      return synchronized(this) {
        sharedHost ?: buildBubbleHost(context.applicationContext).also {
          sharedHost = it
        }
      }
    }

    @OptIn(UnstableReactNativeAPI::class)
    private fun buildBubbleHost(context: Context): ReactHost {
      val packageList = PackageList(context.applicationContext as Application).packages.apply {
        add(MeelySmsPackage())
      }
      val bundleLoader = JSBundleLoader.createAssetLoader(
          context,
          "assets://index.android.bundle",
          true,
      )
      val delegate = DefaultReactHostDelegate(
          jsMainModulePath = "index",
          jsBundleLoader = bundleLoader,
          reactPackages = packageList,
          jsRuntimeFactory = HermesInstance(),
          turboModuleManagerDelegateBuilder =
              DefaultTurboModuleManagerDelegate.Builder(),
      )
      val componentFactory = ComponentFactory()
      DefaultComponentsRegistry.register(componentFactory)
      return ReactHostImpl(
          context,
          delegate,
          componentFactory,
          true,
          BuildConfig.DEBUG,
      )
    }
  }
}
