import org.apache.jackrabbit.core.fs.FileSystem
import org.jahia.api.Constants
import org.jahia.services.content.JCRCallback
import org.jahia.services.content.JCRNodeWrapper
import org.jahia.services.content.JCRPublicationService
import org.jahia.services.content.JCRSessionFactory
import org.jahia.services.content.JCRSessionWrapper
import org.jahia.services.content.JCRTemplate
import org.jahia.services.sites.JahiaSitesService
import org.jahia.services.templates.ModuleVersion
import org.jahia.services.usermanager.JahiaUserManagerService

// Gives each store that has no module statuses the statuses that a new store gets. A store is a site on this
// template set. The patch copies contents/module-statuses of the deployed template set, the seed of settings/import.xml,
// with the texts of each status, and publishes it. A store that has the list keeps it, and no module changes. The
// engine ships settings/ as META-INF/, and Jahia runs this patch once, even after a failure, so each failure logs the
// manual fix.

String templateSet = 'jahia-store-template'
String listName = 'module-statuses'
String listPath = 'contents' + FileSystem.SEPARATOR + listName
String manualFix = "in jContent, create a site on the template set, export its ${listPath}, import it into the contents " +
        'folder of the store, publish it, then delete the site'
JCRTemplate jcrTemplate = JCRTemplate.getInstance()

// The seed of the highest deployed version of the template set, and the stores.
Map found
try {
    found = jcrTemplate.doExecuteWithSystemSessionAsUser(null, Constants.EDIT_WORKSPACE, null, { JCRSessionWrapper session ->
        String modulePath = FileSystem.SEPARATOR + 'modules' + FileSystem.SEPARATOR + templateSet
        JCRNodeWrapper seed = session.getNode(modulePath).getNodes().findAll { JCRNodeWrapper version ->
            version.isNodeType('jnt:moduleVersion') && version.hasNode(listPath)
        }.max { JCRNodeWrapper version -> new ModuleVersion(version.name) }?.getNode(listPath)
        List<String> stores = JahiaSitesService.getInstance().getSitesNodeList(session).findAll { site ->
            site.hasProperty('j:templatesSet') && site.getProperty('j:templatesSet').string == templateSet
        }*.path
        [seed: seed?.path, stores: stores]
    } as JCRCallback<Map>)
} catch (Exception e) {
    log.error('Cannot read the module statuses of {} or its stores. For each store with no {}: {}', templateSet,
            listPath, manualFix, e)
    return
}
if (found.stores.isEmpty()) {
    log.info('No site uses the template set {}: no module status to create', templateSet)
    return
}
if (found.seed == null) {
    log.error('No deployed version of {} holds {}. For each store with no {} among {}: {}', templateSet, listPath,
            listPath, found.stores.join(', '), manualFix)
    return
}

// Copies the seed into each store that has no list. Each store saves in its own session, so a store that fails logs
// its manual fix and leaves no change to the next one.
List<Map> created = []
found.stores.each { String sitePath ->
    try {
        Map store = jcrTemplate.doExecuteWithSystemSessionAsUser(null, Constants.EDIT_WORKSPACE, null, { JCRSessionWrapper session ->
            def site = session.getNode(sitePath)
            if (site.hasNode(listPath)) {
                log.info('The store {} has its {}: nothing to create', sitePath, listPath)
                return null
            }
            def contents = site.getNode('contents')
            session.getNode(found.seed).copy(contents, listName, false)
            def list = contents.getNode(listName)
            Map copied = [path: list.path, id: list.identifier, languages: site.getLanguages()]
            session.save()
            copied
        } as JCRCallback<Map>)
        if (store != null) {
            created << store
        }
    } catch (Exception e) {
        log.error('Cannot create the module statuses of the store {}: {}', sitePath, manualFix, e)
    }
}
if (created.isEmpty()) {
    return
}

// The storefront reads the statuses in the live workspace. The publication reads the session of the current user,
// and a module start may have none, so it runs as root.
JCRSessionFactory sessionFactory = JCRSessionFactory.getInstance()
def previousUser = sessionFactory.getCurrentUser()
try {
    sessionFactory.setCurrentUser(JahiaUserManagerService.getInstance().lookupRootUser().getJahiaUser())
    created.each { Map store ->
        try {
            JCRPublicationService.getInstance().publishByMainId(store.id, Constants.EDIT_WORKSPACE,
                    Constants.LIVE_WORKSPACE, store.languages as Set, true, null)
            log.info('Created and published the module statuses {}', store.path)
        } catch (Exception e) {
            log.error('Created the module statuses {}, but cannot publish them: publish them in jContent', store.path, e)
        }
    }
} catch (Exception e) {
    log.error('Created the module statuses {}, but cannot publish them: publish them in jContent',
            created*.path.join(', '), e)
} finally {
    try {
        // A thread with no request has no filter that closes the sessions of the publication.
        if (previousUser == null && sessionFactory.getCurrentUser() != null) {
            sessionFactory.closeAllSessions()
        }
    } finally {
        sessionFactory.setCurrentUser(previousUser)
    }
}
